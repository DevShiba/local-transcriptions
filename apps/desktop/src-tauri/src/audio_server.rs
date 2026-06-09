use std::{
    io::{Read, Seek, SeekFrom},
    net::TcpListener,
    path::{Path, PathBuf},
    sync::Arc,
};

use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
};

/// Runtime configuration returned from [`start`] and exposed to the frontend.
pub struct Config {
    pub port: u16,
    /// Random 128-bit token that every request must present as `?token=...`.
    /// Generated once per process; acts as a shared secret between the Tauri
    /// backend and its own WebView, defeating DNS-rebinding attacks.
    pub token: String,
}

struct State {
    output_dir: PathBuf, // already canonicalized
    port: u16,
    token: String,
}

/// Bind a loopback TCP server for audio file serving and return its config.
///
/// Uses plain HTTP/1.1 on 127.0.0.1 so that WebKitGTK's GStreamer back-end
/// (which handles `<audio>` loading independently of Tauri's custom-scheme
/// handler) can reach local audio files. Range requests are supported for
/// seeking.
pub fn start(output_dir: PathBuf) -> std::io::Result<Config> {
    // Canonicalize output_dir once so the starts_with check is robust even if
    // the base path itself contains symlinks.
    let output_dir = std::fs::canonicalize(&output_dir).unwrap_or(output_dir);

    let std_listener = TcpListener::bind("127.0.0.1:0")?;
    let port = std_listener.local_addr()?.port();
    let token = uuid::Uuid::new_v4().to_string().replace('-', "");

    let state = Arc::new(State {
        output_dir,
        port,
        token: token.clone(),
    });

    // `from_std` must be called inside the Tokio runtime context (it registers
    // the fd with the reactor). Tauri's setup closure is synchronous and runs
    // before the reactor is active on this thread, so we move the conversion
    // into the spawned task where the runtime is guaranteed to be running.
    tauri::async_runtime::spawn(async move {
        std_listener
            .set_nonblocking(true)
            .expect("set_nonblocking failed");
        let tokio_listener = tokio::net::TcpListener::from_std(std_listener)
            .expect("failed to convert TCP listener");

        loop {
            let Ok((stream, _)) = tokio_listener.accept().await else {
                continue;
            };
            let s = Arc::clone(&state);
            tauri::async_runtime::spawn(async move {
                handle(stream, &s).await;
            });
        }
    });

    Ok(Config { port, token })
}

// ── request handler ──────────────────────────────────────────────────────────

async fn handle(mut stream: TcpStream, state: &State) {
    // Read until end-of-headers (\r\n\r\n), capped at 64 KiB.
    let mut raw = Vec::with_capacity(2048);
    let mut chunk = [0u8; 1024];
    loop {
        match stream.read(&mut chunk).await {
            Ok(0) | Err(_) => return,
            Ok(n) => raw.extend_from_slice(&chunk[..n]),
        }
        if raw.windows(4).any(|w| w == b"\r\n\r\n") {
            break;
        }
        if raw.len() > 65_536 {
            return;
        }
    }

    let Ok(request) = std::str::from_utf8(&raw) else {
        return;
    };

    let first_line = request.lines().next().unwrap_or("");
    let url = match parse_url(first_line) {
        Some(u) => u,
        None => {
            respond_status(&mut stream, 400).await;
            return;
        }
    };

    // ── security: Host validation (defeats DNS rebinding) ────────────────────
    // The rebound hostname will appear in the Host header, so we reject
    // anything other than the exact loopback address and port we bound.
    let host_value = header_value(request, "host").unwrap_or_default();
    let expected_hosts = [
        format!("127.0.0.1:{}", state.port),
        format!("localhost:{}", state.port),
    ];
    if !expected_hosts.iter().any(|h| h == &host_value) {
        respond_status(&mut stream, 403).await;
        return;
    }

    // ── security: per-process token ──────────────────────────────────────────
    // Generated at startup and returned to the WebView via IPC. A page from an
    // external origin cannot know this value even after a DNS rebind.
    let query = url.find('?').map(|i| &url[i + 1..]).unwrap_or("");
    let request_token = query
        .split('&')
        .find_map(|kv| kv.strip_prefix("token="))
        .unwrap_or("");

    if request_token != state.token {
        respond_status(&mut stream, 403).await;
        return;
    }

    let encoded_path = query
        .split('&')
        .find_map(|kv| kv.strip_prefix("path="))
        .unwrap_or("");

    let file_path = PathBuf::from(percent_decode(encoded_path.as_bytes()));

    // Security: resolve symlinks and verify the file lives under output_dir.
    let canonical = match std::fs::canonicalize(&file_path) {
        Ok(p) => p,
        Err(_) => {
            respond_status(&mut stream, 404).await;
            return;
        }
    };
    if !canonical.starts_with(&state.output_dir) {
        respond_status(&mut stream, 403).await;
        return;
    }

    let file_len = match std::fs::metadata(&canonical) {
        Ok(m) => m.len(),
        Err(_) => {
            respond_status(&mut stream, 404).await;
            return;
        }
    };
    let content_type = mime_type(&canonical);

    // Range header (audio elements always send one for seeking).
    let range = header_value(request, "range")
        .as_deref()
        .and_then(|v| parse_byte_range(v, file_len));

    if let Some((start, end)) = range {
        let length = end - start + 1;
        match read_slice(&canonical, start, length) {
            Ok(body) => {
                let header = format!(
                    "HTTP/1.1 206 Partial Content\r\n\
                     Content-Type: {content_type}\r\n\
                     Content-Range: bytes {start}-{end}/{file_len}\r\n\
                     Content-Length: {length}\r\n\
                     Accept-Ranges: bytes\r\n\
                     Connection: close\r\n\r\n"
                );
                stream.write_all(header.as_bytes()).await.ok();
                stream.write_all(&body).await.ok();
            }
            Err(_) => respond_status(&mut stream, 500).await,
        }
        return;
    }

    match std::fs::read(&canonical) {
        Ok(body) => {
            let header = format!(
                "HTTP/1.1 200 OK\r\n\
                 Content-Type: {content_type}\r\n\
                 Content-Length: {}\r\n\
                 Accept-Ranges: bytes\r\n\
                 Connection: close\r\n\r\n",
                body.len()
            );
            stream.write_all(header.as_bytes()).await.ok();
            stream.write_all(&body).await.ok();
        }
        Err(_) => respond_status(&mut stream, 500).await,
    }
}

async fn respond_status(stream: &mut TcpStream, code: u16) {
    let msg = match code {
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        _ => "Internal Server Error",
    };
    let r = format!("HTTP/1.1 {code} {msg}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    stream.write_all(r.as_bytes()).await.ok();
}

// ── helpers ──────────────────────────────────────────────────────────────────

fn parse_url(request_line: &str) -> Option<&str> {
    let mut parts = request_line.splitn(3, ' ');
    parts.next(); // method
    parts.next() // URL
}

/// Case-insensitive header value lookup.
fn header_value(request: &str, name: &str) -> Option<String> {
    let prefix = format!("{}: ", name.to_ascii_lowercase());
    request.lines().find_map(|line| {
        let lower = line.to_ascii_lowercase();
        lower.strip_prefix(&prefix).map(|_| {
            line.split_once(':')
                .map(|x| x.1)
                .unwrap_or("")
                .trim()
                .to_owned()
        })
    })
}

fn parse_byte_range(header: &str, total: u64) -> Option<(u64, u64)> {
    let range = header.strip_prefix("bytes=")?;
    let (start_str, end_str) = range.split_once('-')?;
    let start: u64 = start_str.trim().parse().ok()?;
    let end: u64 = if end_str.trim().is_empty() {
        total.saturating_sub(1)
    } else {
        end_str
            .trim()
            .parse::<u64>()
            .ok()?
            .min(total.saturating_sub(1))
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
