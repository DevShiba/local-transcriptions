use std::path::PathBuf;

use serde::Serialize;
use tauri::{Emitter, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tokio::sync::oneshot;
use transcription_core::{
    AudioQuality, ConfigOverrides, JobMetadata, PipelineConfig, transcribe_with_progress,
};

use crate::{
    jobs::{status_stage_name, validate_id},
    ollama, secrets,
    state::AppState,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TranscriptionProgress {
    stage: &'static str,
    /// 0-100 percentage within the current stage; 0 means indeterminate
    pct: u8,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TranslationResult {
    language: String,
    path: String,
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn start_transcription(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    input_path: Option<String>,
    ytdlp_url: Option<String>,
    audio_quality: Option<String>,
    title: String,
    language: String,
    diarize: bool,
    two_channel: bool,
    num_speakers: Option<u16>,
    model_path: Option<String>,
    diarization_model: Option<String>,
) -> Result<JobMetadata, String> {
    let project_root = state.project_root.clone();
    let output_dir = state.output_dir.clone();
    let app_notify = app.clone();
    // Without an app-stored token the diarization script falls back to HF_TOKEN from the
    // environment or .env, so a credential store that cannot be read is not fatal here.
    let hf_token = if diarize {
        secrets::read_hf_token().unwrap_or_else(|error| {
            tracing::warn!(%error, "HF token not read from the credential store");
            None
        })
    } else {
        None
    };

    let result = tauri::async_runtime::spawn_blocking(move || {
        let quality = match audio_quality.as_deref() {
            Some("medium") => AudioQuality::Medium,
            Some("low") => AudioQuality::Low,
            _ => AudioQuality::Best,
        };
        let config = PipelineConfig::from_sources(
            &project_root,
            ConfigOverrides {
                input_path: input_path
                    .map(PathBuf::from)
                    .unwrap_or_else(|| PathBuf::from("youtube")),
                title: if title.trim().is_empty() {
                    None
                } else {
                    Some(title.trim().to_owned())
                },
                language: Some(language),
                output_dir: Some(output_dir),
                diarize,
                two_channel,
                num_speakers,
                ytdlp_url,
                audio_quality: quality,
                model: model_path.map(PathBuf::from),
                diarization_model,
                hf_token,
                ..Default::default()
            },
        )
        .map_err(|e| e.to_string())?;

        transcribe_with_progress(&config, move |status, pct| {
            let _ = app.emit(
                "transcription:progress",
                TranscriptionProgress {
                    stage: status_stage_name(&status),
                    pct,
                },
            );
        })
        .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?;

    match &result {
        Ok(metadata) => {
            let label = metadata.title.as_deref().unwrap_or("Transcription");
            app_notify
                .notification()
                .builder()
                .title("Transcription complete")
                .body(format!("\"{label}\" is ready."))
                .show()
                .ok();
        }
        Err(_) => {
            app_notify
                .notification()
                .builder()
                .title("Transcription failed")
                .body("Open the app to see what went wrong.")
                .show()
                .ok();
        }
    }

    result
}

#[tauri::command]
pub async fn read_transcript(
    state: State<'_, AppState>,
    path: String,
) -> Result<serde_json::Value, String> {
    let canonical = dunce::canonicalize(&path).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }
    let content = std::fs::read_to_string(&canonical).map_err(|e| e.to_string())?;
    serde_json::from_str(&content).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn save_transcript(
    state: State<'_, AppState>,
    path: String,
    data: serde_json::Value,
) -> Result<(), String> {
    let canonical = dunce::canonicalize(&path).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }
    let content = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    std::fs::write(&canonical, content).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn export_transcript(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    job_id: String,
    format: String,
) -> Result<bool, String> {
    validate_id(&job_id)?;

    let (filter_name, filter_ext): (&str, &[&str]) = match format.as_str() {
        "txt" => ("Text file", &["txt"]),
        "srt" => ("SubRip subtitle", &["srt"]),
        _ => return Err("invalid format: must be 'txt' or 'srt'".to_string()),
    };

    let job_file = state.output_dir.join(&job_id).join("job.json");
    let canonical = dunce::canonicalize(&job_file).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }

    let content = std::fs::read_to_string(&canonical).map_err(|e| e.to_string())?;
    let job: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;

    let source_key = if format == "txt" {
        "output_txt_path"
    } else {
        "output_srt_path"
    };
    let source_path = job[source_key]
        .as_str()
        .ok_or_else(|| format!("{format} output not available for this job"))?;

    let source = std::path::Path::new(source_path);
    if !source.exists() {
        return Err(format!("transcript file not found at {source_path}"));
    }

    let raw_name = job["title"]
        .as_str()
        .or_else(|| {
            job["input_path"]
                .as_str()
                .and_then(|p| std::path::Path::new(p).file_stem())
                .and_then(|s| s.to_str())
        })
        .unwrap_or("transcript");
    let safe_name: String = raw_name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, '-' | '_' | ' ') {
                c
            } else {
                '_'
            }
        })
        .take(60)
        .collect();
    let suggested = format!("{}.{format}", safe_name.trim());

    let (tx, rx) = oneshot::channel::<Option<PathBuf>>();
    app.dialog()
        .file()
        .set_file_name(&suggested)
        .add_filter(filter_name, filter_ext)
        .save_file(move |path| {
            let _ = tx.send(path.map(|p| PathBuf::from(p.to_string())));
        });

    let Some(dest) = rx.await.map_err(|_| "dialog closed".to_string())? else {
        return Ok(false);
    };

    std::fs::copy(source, &dest).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn translate_transcript(
    state: State<'_, AppState>,
    job_id: String,
    target_language: String,
    model: String,
    ollama_base_url: Option<String>,
) -> Result<TranslationResult, String> {
    validate_id(&job_id)?;
    if target_language.trim().is_empty() || model.trim().is_empty() {
        return Err("target_language and model are required".to_string());
    }

    let job_dir = state.output_dir.join(&job_id);
    let canonical_dir = dunce::canonicalize(&job_dir).map_err(|e| e.to_string())?;
    if !canonical_dir.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }

    let job_file = canonical_dir.join("job.json");
    let job_raw = std::fs::read_to_string(&job_file).map_err(|e| e.to_string())?;
    let job: serde_json::Value = serde_json::from_str(&job_raw).map_err(|e| e.to_string())?;

    let transcript_path = job["transcript_json_path"]
        .as_str()
        .ok_or("no transcript available for this job")?;

    let transcript_canonical = dunce::canonicalize(transcript_path).map_err(|e| e.to_string())?;
    if !transcript_canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }

    let transcript_raw =
        std::fs::read_to_string(&transcript_canonical).map_err(|e| e.to_string())?;
    let mut transcript: serde_json::Value =
        serde_json::from_str(&transcript_raw).map_err(|e| e.to_string())?;

    let segments = transcript["segments"]
        .as_array()
        .ok_or("transcript has no segments")?;

    if segments.is_empty() {
        return Err("transcript has no segments to translate".to_string());
    }

    let numbered_input: String = segments
        .iter()
        .enumerate()
        .map(|(i, seg)| format!("{}. {}", i + 1, seg["text"].as_str().unwrap_or("").trim()))
        .collect::<Vec<_>>()
        .join("\n");

    let segment_count = segments.len();

    let system = "You are a professional translator. You receive a numbered list of transcript \
        segments. Translate each line to the requested language. Return ONLY the numbered \
        translations in the exact same format (\"1. text\", \"2. text\", …). \
        Do not add commentary, notes, or change the numbering.";

    let user_msg = format!("Translate each line to {target_language}:\n\n{numbered_input}");

    let base_url =
        ollama::resolve_local_base_url(ollama_base_url.as_deref(), &state.ollama_base_url)?;
    let response = ollama::call_ollama(&base_url, &model, system, &user_msg).await?;

    let translations = parse_numbered_translations(&response, segment_count);

    if let Some(segs) = transcript["segments"].as_array_mut() {
        for (i, seg) in segs.iter_mut().enumerate() {
            let translated = translations
                .get(i)
                .filter(|t| !t.is_empty())
                .cloned()
                .unwrap_or_else(|| seg["text"].as_str().unwrap_or("").to_string());
            seg["text"] = serde_json::Value::String(translated);
        }
    }
    transcript["language"] = serde_json::Value::String(target_language.clone());

    let safe_lang: String = target_language
        .chars()
        .map(|c| {
            if c.is_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '_'
            }
        })
        .collect();
    let translation_file = canonical_dir.join(format!("translation_{safe_lang}.json"));
    std::fs::write(
        &translation_file,
        serde_json::to_string_pretty(&transcript).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    let path = translation_file.to_string_lossy().into_owned();

    let mut job_value: serde_json::Value =
        serde_json::from_str(&job_raw).map_err(|e| e.to_string())?;
    if !job_value["translations"].is_object() {
        job_value["translations"] = serde_json::Value::Object(serde_json::Map::new());
    }
    job_value["translations"][&target_language] = serde_json::Value::String(path.clone());
    let updated = serde_json::to_string_pretty(&job_value).map_err(|e| e.to_string())? + "\n";
    std::fs::write(&job_file, updated).map_err(|e| e.to_string())?;

    Ok(TranslationResult {
        language: target_language,
        path,
    })
}

fn parse_numbered_translations(response: &str, expected: usize) -> Vec<String> {
    let mut results: Vec<String> = Vec::with_capacity(expected);
    let mut current = String::new();
    let mut in_item = false;

    for line in response.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        // Accept "N. text" or "N) text"
        let is_numbered = line
            .split_once(". ")
            .or_else(|| line.split_once(") "))
            .filter(|(prefix, _)| !prefix.is_empty() && prefix.chars().all(|c| c.is_ascii_digit()));

        if let Some((_, rest)) = is_numbered {
            if in_item {
                results.push(current.trim().to_string());
            }
            current = rest.to_string();
            in_item = true;
        } else if in_item {
            // Continuation of a multi-line segment
            current.push(' ');
            current.push_str(line);
        }
    }
    if in_item && !current.is_empty() {
        results.push(current.trim().to_string());
    }

    results
}

#[cfg(test)]
mod tests {
    use super::parse_numbered_translations;

    #[test]
    fn parse_numbered_empty_input_returns_empty_vec() {
        assert_eq!(parse_numbered_translations("", 0), Vec::<String>::new());
    }

    #[test]
    fn parse_numbered_dot_separator() {
        let input = "1. Hello world\n2. How are you";
        assert_eq!(
            parse_numbered_translations(input, 2),
            vec!["Hello world", "How are you"]
        );
    }

    #[test]
    fn parse_numbered_paren_separator() {
        let input = "1) First\n2) Second";
        assert_eq!(
            parse_numbered_translations(input, 2),
            vec!["First", "Second"]
        );
    }

    #[test]
    fn parse_numbered_multiline_segment_joined_with_space() {
        let input = "1. First line\ncontinuation here\n2. Second";
        assert_eq!(
            parse_numbered_translations(input, 2),
            vec!["First line continuation here", "Second"]
        );
    }

    #[test]
    fn parse_numbered_skips_blank_lines() {
        let input = "1. Hello\n\n2. World";
        assert_eq!(
            parse_numbered_translations(input, 2),
            vec!["Hello", "World"]
        );
    }

    #[test]
    fn parse_numbered_no_numbered_lines_returns_empty() {
        assert_eq!(
            parse_numbered_translations("just some text", 1),
            Vec::<String>::new()
        );
    }

    #[test]
    fn parse_numbered_ignores_preamble_before_first_item() {
        let input = "Here are the translations:\n1. First\n2. Second";
        assert_eq!(
            parse_numbered_translations(input, 2),
            vec!["First", "Second"]
        );
    }

    #[test]
    fn parse_numbered_trims_surrounding_whitespace() {
        let input = "  1. Hello   \n  2. World  ";
        assert_eq!(
            parse_numbered_translations(input, 2),
            vec!["Hello", "World"]
        );
    }
}
