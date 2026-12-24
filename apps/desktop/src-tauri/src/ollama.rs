use std::{net::IpAddr, time::Duration};

use serde::{Deserialize, Serialize};
use tauri::Emitter;

#[derive(Clone, Serialize)]
struct StreamToken {
    id: String,
    token: String,
}

pub fn resolve_local_base_url(input: Option<&str>, fallback: &str) -> Result<String, String> {
    let raw = input
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(fallback)
        .trim_end_matches('/')
        .to_owned();

    if !is_local_model_endpoint(&raw) {
        return Err(
            "Only local model endpoints are supported. Use localhost, loopback, LAN, or VPN hosts."
                .to_owned(),
        );
    }

    Ok(raw)
}

enum Host {
    Ip(IpAddr),
    Name(String),
}

/// The host a request to this address would go to, read with the parser that sends the request.
fn host_of(base_url: &str) -> Option<Host> {
    let url = reqwest::Url::parse(base_url).ok()?;
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    let host = url.host_str()?.trim_matches(['[', ']']);
    Some(match host.parse() {
        Ok(ip) => Host::Ip(ip),
        Err(_) => Host::Name(host.to_ascii_lowercase()),
    })
}

fn is_local_model_endpoint(base_url: &str) -> bool {
    match host_of(base_url) {
        Some(Host::Ip(IpAddr::V4(ip))) => {
            // 100.64.0.0/10 is what VPNs such as Tailscale hand out.
            let [first, second, ..] = ip.octets();
            ip.is_loopback()
                || ip.is_private()
                || ip.is_unspecified()
                || (first == 100 && (64..=127).contains(&second))
        }
        Some(Host::Ip(IpAddr::V6(ip))) => ip.is_loopback(),
        Some(Host::Name(name)) => {
            name == "localhost"
                || name.ends_with(".local")
                || name.ends_with(".lan")
                || name.ends_with(".internal")
        }
        None => false,
    }
}

/// Whether an accepted address is this computer, not another one on the network.
pub fn is_loopback(base_url: &str) -> bool {
    match host_of(base_url) {
        Some(Host::Ip(ip)) => ip.is_loopback() || ip.is_unspecified(),
        Some(Host::Name(name)) => name == "localhost",
        None => false,
    }
}

/// Takes the complete lines out of a buffer of Ollama's NDJSON stream and returns their text.
/// Bytes are decoded a whole line at a time: a network chunk can end inside a character.
fn take_content(buffer: &mut Vec<u8>) -> Result<Vec<String>, String> {
    #[derive(Deserialize)]
    struct Line {
        message: Option<LineMessage>,
        error: Option<String>,
    }
    #[derive(Deserialize)]
    struct LineMessage {
        content: String,
    }

    let Some(end) = buffer.iter().rposition(|&b| b == b'\n') else {
        return Ok(Vec::new());
    };
    let complete: Vec<u8> = buffer.drain(..=end).collect();

    let mut content = Vec::new();
    for line in String::from_utf8_lossy(&complete).lines() {
        let Ok(line) = serde_json::from_str::<Line>(line.trim()) else {
            continue;
        };
        if let Some(error) = line.error {
            return Err(format!("Ollama stopped: {error}"));
        }
        if let Some(message) = line.message.filter(|m| !m.content.is_empty()) {
            content.push(message.content);
        }
    }
    Ok(content)
}

/// Streams the Ollama response, emitting `{event_name}` events per chunk.
/// Returns the full assembled content.
pub async fn call_ollama_streaming(
    app: &tauri::AppHandle,
    event_name: &str,
    event_id: &str,
    base_url: &str,
    model: &str,
    system: &str,
    user_msg: &str,
) -> Result<String, String> {
    // Longest silence, not longest answer: a long translation may well take longer.
    let idle = Duration::from_secs(300);
    stream_chat(base_url, model, system, user_msg, idle, |token| {
        let _ = app.emit(
            event_name,
            StreamToken {
                id: event_id.to_string(),
                token,
            },
        );
    })
    .await
}

async fn stream_chat(
    base_url: &str,
    model: &str,
    system: &str,
    user_msg: &str,
    idle: Duration,
    mut on_token: impl FnMut(String),
) -> Result<String, String> {
    #[derive(Serialize)]
    struct Message {
        role: &'static str,
        content: String,
    }
    #[derive(Serialize)]
    struct ChatRequest {
        model: String,
        messages: Vec<Message>,
        stream: bool,
    }
    let url = format!("{}/api/chat", base_url);
    let client = reqwest::Client::builder()
        .read_timeout(idle)
        .build()
        .map_err(|e| e.to_string())?;

    let mut response = client
        .post(&url)
        .json(&ChatRequest {
            model: model.to_string(),
            messages: vec![
                Message {
                    role: "system",
                    content: system.to_string(),
                },
                Message {
                    role: "user",
                    content: user_msg.to_string(),
                },
            ],
            stream: true,
        })
        .send()
        .await
        .map_err(|e| {
            if e.is_connect() {
                "Could not connect to Ollama. Make sure it is running (ollama serve).".to_string()
            } else {
                format!("Network error: {}", e)
            }
        })?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        if status.as_u16() == 404 {
            return Err(format!(
                "Model '{}' not found. Pull it first: ollama pull {}",
                model, model
            ));
        }
        return Err(format!("Ollama returned {}: {}", status, body));
    }

    let mut full_content = String::new();
    let mut buffer = Vec::new();

    loop {
        let chunk = response
            .chunk()
            .await
            .map_err(|e| format!("Stream error: {}", e))?;
        match &chunk {
            Some(bytes) => buffer.extend_from_slice(bytes),
            // The last line may arrive without its newline.
            None => buffer.push(b'\n'),
        }
        for token in take_content(&mut buffer)? {
            full_content.push_str(&token);
            on_token(token);
        }
        if chunk.is_none() {
            break;
        }
    }

    Ok(full_content)
}

pub async fn list_models(base_url: &str) -> Result<Vec<String>, String> {
    #[derive(Deserialize)]
    struct ModelInfo {
        name: String,
    }
    #[derive(Deserialize)]
    struct TagsResponse {
        models: Vec<ModelInfo>,
    }

    let url = format!("{}/api/tags", base_url);
    let client = reqwest::Client::new();

    let response = client
        .get(&url)
        .timeout(Duration::from_secs(5))
        .send()
        .await
        .map_err(|e| {
            if e.is_connect() {
                "Ollama is not running. Start it with: ollama serve".to_string()
            } else {
                e.to_string()
            }
        })?;

    if !response.status().is_success() {
        return Err(format!("Failed to list models: {}", response.status()));
    }

    let parsed: TagsResponse = response.json().await.map_err(|e| e.to_string())?;
    let mut names: Vec<String> = parsed.models.into_iter().map(|m| m.name).collect();
    names.sort();
    Ok(names)
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};
    use std::time::Duration;

    use super::{is_loopback, resolve_local_base_url, stream_chat, take_content};

    /// An Ollama that sends five words with `gap` before each, on a port of its own.
    fn slow_ollama(gap: Duration) -> String {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request = [0; 4096];
            let _ = stream.read(&mut request);
            // No length: the answer ends when the connection closes.
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n");
            for _ in 0..5 {
                std::thread::sleep(gap);
                let _ = stream.write_all(line("a").as_bytes());
            }
        });
        url
    }

    fn ask(url: &str, limit: Duration) -> Result<String, String> {
        tauri::async_runtime::block_on(stream_chat(url, "m", "s", "u", limit, |_| {}))
    }

    #[test]
    fn a_long_answer_that_keeps_coming_is_not_cut_off() {
        let url = slow_ollama(Duration::from_millis(150));
        assert_eq!(ask(&url, Duration::from_millis(500)).unwrap(), "aaaaa");
    }

    #[test]
    fn an_answer_that_stops_coming_fails() {
        let url = slow_ollama(Duration::from_secs(2));
        assert!(ask(&url, Duration::from_millis(300)).is_err());
    }

    fn line(content: &str) -> String {
        format!("{{\"message\":{{\"content\":\"{content}\"}},\"done\":false}}\n")
    }

    #[test]
    fn a_character_split_between_two_chunks_arrives_whole() {
        let bytes = line("não 日本").into_bytes();
        let split = bytes.iter().position(|&b| b > 127).unwrap() + 1;
        let mut buffer = bytes[..split].to_vec();
        assert_eq!(take_content(&mut buffer).unwrap(), Vec::<String>::new());
        buffer.extend_from_slice(&bytes[split..]);
        assert_eq!(take_content(&mut buffer).unwrap(), vec!["não 日本"]);
        assert!(buffer.is_empty());
    }

    #[test]
    fn whole_lines_are_read_and_the_rest_is_kept() {
        let mut buffer = format!("{}not json\n\n{}{{\"mess", line("A"), line("B")).into_bytes();
        assert_eq!(take_content(&mut buffer).unwrap(), vec!["A", "B"]);
        assert_eq!(buffer, b"{\"mess");
    }

    #[test]
    fn an_error_in_the_middle_of_the_stream_fails_the_call() {
        let mut buffer = format!("{}{{\"error\":\"out of memory\"}}\n", line("A")).into_bytes();
        assert!(
            take_content(&mut buffer)
                .unwrap_err()
                .contains("out of memory")
        );
    }

    #[test]
    fn only_loopback_addresses_are_this_computer() {
        for here in [
            "http://localhost:11434",
            "http://127.0.0.1",
            "http://[::1]:11434",
        ] {
            assert!(is_loopback(here), "{here}");
        }
        for elsewhere in [
            "http://192.168.1.20:11434",
            "https://gpu.local",
            "http://127.lan",
        ] {
            assert!(!is_loopback(elsewhere), "{elsewhere}");
        }
    }

    #[test]
    fn local_endpoint_validation_rejects_public_cloud_hosts() {
        assert!(resolve_local_base_url(Some("https://api.deepseek.com/v1"), "").is_err());
    }

    #[test]
    fn a_public_name_that_looks_like_a_private_address_is_refused() {
        for address in [
            "http://127.example.com",
            "http://10.1.2.3.example.com",
            "http://192.168.1.20.example.com:11434",
            "http://example.com#@localhost",
            "http://example.com?@localhost",
            "http://localhost@example.com",
            "ftp://localhost",
        ] {
            assert!(
                resolve_local_base_url(Some(address), "").is_err(),
                "{address}"
            );
        }
        assert!(resolve_local_base_url(Some("http://[::1]:11434"), "").is_ok());
        assert!(resolve_local_base_url(Some("http://100.100.1.2:11434"), "").is_ok());
    }

    #[test]
    fn local_endpoint_validation_accepts_loopback_and_private_hosts() {
        assert_eq!(
            resolve_local_base_url(Some("http://localhost:11434"), "").unwrap(),
            "http://localhost:11434"
        );
        assert!(resolve_local_base_url(Some("http://192.168.1.20:11434"), "").is_ok());
        assert!(resolve_local_base_url(Some("http://host.docker.internal:11434"), "").is_ok());
    }
}
