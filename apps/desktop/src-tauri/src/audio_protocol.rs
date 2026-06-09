use std::{
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

use tauri::{Manager, Runtime, UriSchemeContext};

use crate::state::AppState;

// Cap per Range request to avoid large in-memory allocations.
const MAX_CHUNK_BYTES: u64 = 4 * 1024 * 1024;

/// Handler for the `audio://` URI scheme.
///
/// Expected URL: `audio://localhost<absolute-path>`
/// e.g. `audio://localhost/home/user/.local/share/.../audio.wav`
pub fn handle<R: Runtime>(
    ctx: UriSchemeContext<'_, R>,
    request: tauri::http::Request<Vec<u8>>,
) -> tauri::http::Response<Vec<u8>> {
    let path = match decode_path(request.uri().path()) {
        Some(p) => p,
        None => return status(400),
    };

    let canonical = match std::fs::canonicalize(&path) {
        Ok(p) => p,
        Err(_) => return status(404),
    };

    let state = ctx.app_handle().state::<AppState>();
    if !canonical.starts_with(&state.output_dir) {
        return status(403);
    }

    let file_len = match std::fs::metadata(&canonical) {
        Ok(m) => m.len(),
        Err(_) => return status(404),
    };

    let content_type = mime_type(&canonical);

    // Range request — standard browser behaviour for audio seeking.
    if let Some(range) = request
        .headers()
        .get("range")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| parse_byte_range(s, file_len))
    {
        let (start, req_end) = range;
        let serve_end = req_end.min(start + MAX_CHUNK_BYTES - 1);
        let length = serve_end - start + 1;

        let buf = match read_slice(&canonical, start, length) {
            Ok(b) => b,
            Err(_) => return status(500),
        };

        return tauri::http::Response::builder()
            .status(206)
            .header("Content-Type", content_type)
            .header("Content-Range", format!("bytes {start}-{serve_end}/{file_len}"))
            .header("Content-Length", length.to_string())
            .header("Accept-Ranges", "bytes")
            .body(buf)
            .unwrap_or_else(|_| status(500));
    }

    // Full file (browser uses this for initial metadata probe).
    match std::fs::read(&canonical) {
        Ok(data) => tauri::http::Response::builder()
            .status(200)
            .header("Content-Type", content_type)
            .header("Content-Length", data.len().to_string())
            .header("Accept-Ranges", "bytes")
            .body(data)
            .unwrap_or_else(|_| status(500)),
        Err(_) => status(500),
    }
}

fn decode_path(url_path: &str) -> Option<PathBuf> {
    // url_path is the path component of `audio://localhost<absolute-path>`,
    // e.g. "/home/user/.local/share/.../audio.wav".
    // Percent-decode for safety, then verify the result is absolute.
    let decoded = percent_decode(url_path.as_bytes());
    let path = PathBuf::from(&decoded);
    path.is_absolute().then_some(path)
}

fn percent_decode(input: &[u8]) -> String {
    let mut out: Vec<u8> = Vec::with_capacity(input.len());
    let mut i = 0;
    while i < input.len() {
        if input[i] == b'%' && i + 2 < input.len() {
            let hi = char::from(input[i + 1]).to_digit(16);
            let lo = char::from(input[i + 2]).to_digit(16);
            if let (Some(hi), Some(lo)) = (hi, lo) {
                out.push((hi * 16 + lo) as u8);
                i += 3;
                continue;
            }
        }
        out.push(input[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn parse_byte_range(header: &str, total: u64) -> Option<(u64, u64)> {
    let range = header.strip_prefix("bytes=")?;
    let (start_str, end_str) = range.split_once('-')?;
    let start: u64 = start_str.parse().ok()?;
    let end: u64 = if end_str.is_empty() {
        total.saturating_sub(1)
    } else {
        end_str.parse::<u64>().ok()?.min(total.saturating_sub(1))
    };
    (start <= end).then_some((start, end))
}

fn read_slice(path: &Path, offset: u64, length: u64) -> std::io::Result<Vec<u8>> {
    let mut file = std::fs::File::open(path)?;
    file.seek(SeekFrom::Start(offset))?;
    let mut buf = vec![0u8; length as usize];
    file.read_exact(&mut buf)?;
    Ok(buf)
}

fn mime_type(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()) {
        Some("wav") => "audio/wav",
        Some("mp3") => "audio/mpeg",
        Some("m4a" | "mp4") => "audio/mp4",
        Some("ogg") => "audio/ogg",
        Some("flac") => "audio/flac",
        Some("webm") => "audio/webm",
        Some("aac") => "audio/aac",
        Some("opus") => "audio/opus",
        _ => "application/octet-stream",
    }
}

fn status(code: u16) -> tauri::http::Response<Vec<u8>> {
    tauri::http::Response::builder()
        .status(code)
        .body(Vec::new())
        .unwrap()
}
