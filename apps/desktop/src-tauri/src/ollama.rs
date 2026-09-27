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

fn is_local_model_endpoint(base_url: &str) -> bool {
    let Some(rest) = base_url
        .strip_prefix("http://")
        .or_else(|| base_url.strip_prefix("https://"))
    else {
        return false;
    };

    let authority = rest.split('/').next().unwrap_or("");
    let host = authority
        .rsplit_once('@')
        .map(|(_, host)| host)
        .unwrap_or(authority)
        .trim();

    let host = if let Some(stripped) = host.strip_prefix('[') {
        stripped.split(']').next().unwrap_or("")
    } else {
        host.split(':').next().unwrap_or("")
    }
    .to_ascii_lowercase();

    if host.is_empty() {
        return false;
    }

    if matches!(
        host.as_str(),
        "localhost" | "0.0.0.0" | "::1" | "host.docker.internal"
    ) || host.starts_with("127.")
        || host.ends_with(".local")
        || host.ends_with(".lan")
        || host.ends_with(".internal")
    {
        return true;
    }

    let octets: Vec<u8> = host
        .split('.')
        .filter_map(|part| part.parse().ok())
        .collect();
    matches!(
        octets.as_slice(),
        [10, _, _, _] | [192, 168, _, _] | [172, 16..=31, _, _] | [100, 64..=127, _, _]
    )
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
    #[derive(Deserialize)]
    struct StreamChunk {
        message: Option<ChunkMessage>,
        #[serde(default)]
        done: bool,
    }
    #[derive(Deserialize)]
    struct ChunkMessage {
        content: String,
    }

    let url = format!("{}/api/chat", base_url);
    let client = reqwest::Client::new();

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
        .timeout(std::time::Duration::from_secs(300))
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
    let mut line_buf = String::new();

    // Read the streaming NDJSON response chunk by chunk without extra dependencies.
    while let Some(bytes) = response
        .chunk()
        .await
        .map_err(|e| format!("Stream error: {}", e))?
    {
        line_buf.push_str(&String::from_utf8_lossy(&bytes));

        while let Some(nl) = line_buf.find('\n') {
            let line = line_buf[..nl].trim().to_string();
            line_buf = line_buf[nl + 1..].to_string();

            if line.is_empty() {
                continue;
            }

            if let Ok(chunk) = serde_json::from_str::<StreamChunk>(&line) {
                if let Some(msg) = chunk.message {
                    if !msg.content.is_empty() {
                        full_content.push_str(&msg.content);
                        let _ = app.emit(
                            event_name,
                            StreamToken {
                                id: event_id.to_string(),
                                token: msg.content,
                            },
                        );
                    }
                }
                if chunk.done {
                    break;
                }
            }
        }
    }

    Ok(full_content)
}

/// Non-streaming Ollama call. Use for structured tasks where streaming offers no UX benefit.
pub async fn call_ollama(
    base_url: &str,
    model: &str,
    system: &str,
    user_msg: &str,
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
    #[derive(Deserialize)]
    struct ChatResponse {
        message: Option<ResponseMessage>,
    }
    #[derive(Deserialize)]
    struct ResponseMessage {
        content: String,
    }

    let url = format!("{}/api/chat", base_url);
    let client = reqwest::Client::new();

    let response = client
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
            stream: false,
        })
        .timeout(std::time::Duration::from_secs(300))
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

    let parsed: ChatResponse = response.json().await.map_err(|e| e.to_string())?;
    Ok(parsed.message.map(|m| m.content).unwrap_or_default())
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
        .timeout(std::time::Duration::from_secs(5))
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

/// Parses a buffer of NDJSON lines (Ollama streaming format) and returns the
/// concatenated message content. Each line is a JSON object with an optional
/// `message.content` field; malformed or empty lines are silently skipped.
#[cfg(test)]
fn parse_ndjson_chunks(ndjson: &str) -> String {
    #[derive(serde::Deserialize)]
    struct Chunk {
        message: Option<Msg>,
    }
    #[derive(serde::Deserialize)]
    struct Msg {
        content: String,
    }

    let mut result = String::new();
    for line in ndjson.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        if let Ok(chunk) = serde_json::from_str::<Chunk>(line) {
            if let Some(msg) = chunk.message {
                if !msg.content.is_empty() {
                    result.push_str(&msg.content);
                }
            }
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::{parse_ndjson_chunks, resolve_local_base_url};

    #[test]
    fn empty_input_returns_empty_string() {
        assert_eq!(parse_ndjson_chunks(""), "");
    }

    #[test]
    fn single_chunk_yields_its_content() {
        let ndjson = r#"{"message":{"role":"assistant","content":"Hello"},"done":false}"#;
        assert_eq!(parse_ndjson_chunks(ndjson), "Hello");
    }

    #[test]
    fn multiple_chunks_are_concatenated_in_order() {
        let ndjson = [
            r#"{"message":{"role":"assistant","content":"Hello"},"done":false}"#,
            r#"{"message":{"role":"assistant","content":" world"},"done":false}"#,
            r#"{"message":{"role":"assistant","content":"!"},"done":true}"#,
        ]
        .join("\n");
        assert_eq!(parse_ndjson_chunks(&ndjson), "Hello world!");
    }

    #[test]
    fn empty_content_chunks_are_skipped() {
        let ndjson = [
            r#"{"message":{"role":"assistant","content":"Hi"},"done":false}"#,
            r#"{"message":{"role":"assistant","content":""},"done":false}"#,
            r#"{"message":{"role":"assistant","content":" there"},"done":true}"#,
        ]
        .join("\n");
        assert_eq!(parse_ndjson_chunks(&ndjson), "Hi there");
    }

    #[test]
    fn blank_lines_between_chunks_are_ignored() {
        let ndjson = [
            r#"{"message":{"role":"assistant","content":"A"},"done":false}"#,
            "",
            r#"{"message":{"role":"assistant","content":"B"},"done":true}"#,
        ]
        .join("\n");
        assert_eq!(parse_ndjson_chunks(&ndjson), "AB");
    }

    #[test]
    fn malformed_lines_are_silently_skipped() {
        let ndjson = [
            "not json at all",
            r#"{"message":{"role":"assistant","content":"ok"},"done":true}"#,
        ]
        .join("\n");
        assert_eq!(parse_ndjson_chunks(&ndjson), "ok");
    }

    #[test]
    fn chunk_without_message_field_contributes_nothing() {
        let ndjson = r#"{"done":true}"#;
        assert_eq!(parse_ndjson_chunks(ndjson), "");
    }

    #[test]
    fn local_endpoint_validation_rejects_public_cloud_hosts() {
        assert!(resolve_local_base_url(Some("https://api.deepseek.com/v1"), "").is_err());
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
