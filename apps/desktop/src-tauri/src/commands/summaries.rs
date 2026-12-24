use tauri::State;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tokio::sync::oneshot;

use crate::{
    jobs::validate_id,
    ollama,
    state::AppState,
    summary::{Summary, collect_summaries},
};

/// The first `limit` characters, with an ellipsis when something was left out.
fn shorten(text: &str, limit: usize) -> String {
    match text.char_indices().nth(limit) {
        Some((end, _)) => format!("{}…", text[..end].trim_end()),
        None => text.to_string(),
    }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn generate_summary(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: String,
    job_ids: Vec<String>,
    transcript_json_paths: Vec<String>,
    prompt: String,
    language: String,
    model: String,
    ollama_base_url: Option<String>,
) -> Result<Summary, String> {
    if job_ids.is_empty() {
        return Err("no jobs provided".to_string());
    }
    for jid in &job_ids {
        validate_id(jid)?;
    }

    #[derive(serde::Deserialize)]
    struct Seg {
        start_ms: u64,
        text: String,
        speaker: Option<String>,
    }
    #[derive(serde::Deserialize)]
    struct Transcript {
        segments: Vec<Seg>,
        #[serde(default)]
        speaker_names: std::collections::HashMap<String, String>,
    }

    fn format_transcript(t: &Transcript) -> String {
        t.segments
            .iter()
            .map(|seg| {
                let total_sec = seg.start_ms / 1000;
                let ts = format!("{:02}:{:02}", (total_sec % 3600) / 60, total_sec % 60);
                let speaker_part = seg
                    .speaker
                    .as_deref()
                    .map(|sp| {
                        format!(
                            "{}: ",
                            t.speaker_names.get(sp).map(|n| n.as_str()).unwrap_or(sp)
                        )
                    })
                    .unwrap_or_default();
                format!("[{}] {}{}", ts, speaker_part, seg.text.trim())
            })
            .collect::<Vec<_>>()
            .join("\n")
    }

    // Read and format all transcripts, combining them with section headers when multiple.
    let mut sections: Vec<String> = Vec::new();
    for (i, path) in transcript_json_paths.iter().enumerate() {
        let canonical = dunce::canonicalize(path).map_err(|e| e.to_string())?;
        if !canonical.starts_with(&state.output_dir) {
            return Err("path outside allowed directory".to_string());
        }
        let raw = std::fs::read_to_string(&canonical).map_err(|e| e.to_string())?;
        let transcript: Transcript = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
        let formatted = format_transcript(&transcript);
        if transcript_json_paths.len() > 1 {
            sections.push(format!("=== Recording {} ===\n{}", i + 1, formatted));
        } else {
            sections.push(formatted);
        }
    }
    let transcript_text = sections.join("\n\n");

    let system = "You are an expert at analyzing and summarizing transcriptions. \
        Generate clear, well-structured summaries based on the user's instructions. \
        Always respond in the language explicitly specified by the user.";

    let user_msg = format!(
        "Instruction: {prompt}\n\nOutput language: {language}\n\nTranscription:\n{transcript_text}\n\nProvide the summary now:"
    );

    // Store in the first (primary) job's directory.
    let primary_job_id = &job_ids[0];
    let summaries_dir = state.output_dir.join(primary_job_id).join("summaries");
    std::fs::create_dir_all(&summaries_dir).map_err(|e| e.to_string())?;

    let base_url =
        ollama::resolve_local_base_url(ollama_base_url.as_deref(), &state.ollama_base_url)?;

    let content = ollama::call_ollama_streaming(
        &app,
        "summary:token",
        &id,
        &base_url,
        &model,
        system,
        &user_msg,
    )
    .await?;

    let s = Summary {
        id: id.clone(),
        job_ids: job_ids.clone(),
        prompt,
        language,
        model,
        content,
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let file_path = summaries_dir.join(format!("{}.json", id));
    std::fs::write(
        &file_path,
        serde_json::to_string_pretty(&s).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;

    let short_prompt = shorten(&s.prompt, 60);
    app.notification()
        .builder()
        .title("Summary ready")
        .body(&short_prompt)
        .show()
        .ok();

    Ok(s)
}

#[tauri::command]
pub async fn load_summaries(
    state: State<'_, AppState>,
    job_id: String,
) -> Result<Vec<Summary>, String> {
    validate_id(&job_id)?;
    let dir = state.output_dir.join(&job_id).join("summaries");
    if !dir.exists() {
        return Ok(Vec::new());
    }
    Ok(collect_summaries(&dir))
}

#[tauri::command]
pub async fn load_all_summaries(state: State<'_, AppState>) -> Result<Vec<Summary>, String> {
    let mut all = Vec::new();
    let Ok(entries) = std::fs::read_dir(&state.output_dir) else {
        return Ok(all);
    };
    for entry in entries.flatten() {
        let dir = entry.path().join("summaries");
        if dir.is_dir() {
            all.extend(collect_summaries(&dir));
        }
    }
    all.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(all)
}

#[tauri::command]
pub async fn delete_summary(
    state: State<'_, AppState>,
    job_id: String,
    summary_id: String,
) -> Result<(), String> {
    validate_id(&job_id)?;
    validate_id(&summary_id)?;
    let path = state
        .output_dir
        .join(&job_id)
        .join("summaries")
        .join(format!("{}.json", summary_id));
    if path.exists() {
        let canonical = dunce::canonicalize(&path).map_err(|e| e.to_string())?;
        if !canonical.starts_with(&state.output_dir) {
            return Err("path outside allowed directory".to_string());
        }
        std::fs::remove_file(&canonical).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub async fn export_summary(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    job_id: String,
    summary_id: String,
) -> Result<bool, String> {
    validate_id(&job_id)?;
    validate_id(&summary_id)?;

    let summary_file = state
        .output_dir
        .join(&job_id)
        .join("summaries")
        .join(format!("{summary_id}.json"));
    let canonical = dunce::canonicalize(&summary_file).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }

    let raw = std::fs::read_to_string(&canonical).map_err(|e| e.to_string())?;
    let summary: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let content = summary["content"]
        .as_str()
        .ok_or("summary has no content")?
        .to_owned();
    let prompt = summary["prompt"].as_str().unwrap_or("summary");

    let safe_name: String = prompt
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, '-' | '_' | ' ') {
                c
            } else {
                '_'
            }
        })
        .take(50)
        .collect();
    let suggested = format!("{}.txt", safe_name.trim());

    let (tx, rx) = oneshot::channel::<Option<std::path::PathBuf>>();
    app.dialog()
        .file()
        .set_file_name(&suggested)
        .add_filter("Text file", &["txt"])
        .save_file(move |path| {
            let _ = tx.send(path.map(|p| std::path::PathBuf::from(p.to_string())));
        });

    let Some(dest) = rx.await.map_err(|_| "dialog closed".to_string())? else {
        return Ok(false);
    };

    std::fs::write(&dest, content).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::shorten;

    #[test]
    fn a_long_prompt_is_cut_between_characters() {
        assert_eq!(shorten("short", 60), "short");
        assert_eq!(shorten("ação é ótima", 4), "ação…");
    }
}
