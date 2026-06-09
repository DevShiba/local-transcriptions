use tauri::State;
use transcription_core::JobMetadata;

use crate::{
    jobs::{collect_jobs, validate_id},
    state::AppState,
};

#[tauri::command]
pub async fn load_jobs(state: State<'_, AppState>) -> Result<Vec<JobMetadata>, String> {
    Ok(collect_jobs(&state.output_dir))
}

#[tauri::command]
pub async fn update_job_tags(
    state: State<'_, AppState>,
    job_id: String,
    tags: Vec<String>,
) -> Result<(), String> {
    validate_id(&job_id)?;
    let job_file = state.output_dir.join(&job_id).join("job.json");
    let canonical = std::fs::canonicalize(&job_file).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }
    let content = std::fs::read_to_string(&canonical).map_err(|e| e.to_string())?;
    let mut job: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    job["tags"] = serde_json::to_value(&tags).map_err(|e| e.to_string())?;
    let updated = serde_json::to_string_pretty(&job).map_err(|e| e.to_string())?;
    std::fs::write(&canonical, updated).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_job_title(
    state: State<'_, AppState>,
    job_id: String,
    title: Option<String>,
) -> Result<(), String> {
    validate_id(&job_id)?;
    let job_file = state.output_dir.join(&job_id).join("job.json");
    let canonical = std::fs::canonicalize(&job_file).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }
    let content = std::fs::read_to_string(&canonical).map_err(|e| e.to_string())?;
    let mut job: serde_json::Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
    match title.as_deref().map(str::trim).filter(|t| !t.is_empty()) {
        Some(t) => job["title"] = serde_json::Value::String(t.to_owned()),
        None => job["title"] = serde_json::Value::Null,
    }
    let updated = serde_json::to_string_pretty(&job).map_err(|e| e.to_string())? + "\n";
    std::fs::write(&canonical, updated).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_job(state: State<'_, AppState>, job_id: String) -> Result<(), String> {
    validate_id(&job_id)?;
    let job_dir = state.output_dir.join(&job_id);
    if !job_dir.exists() {
        return Ok(());
    }
    let canonical = std::fs::canonicalize(&job_dir).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }
    std::fs::remove_dir_all(&canonical).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn delete_all_jobs(state: State<'_, AppState>) -> Result<(), String> {
    let Ok(entries) = std::fs::read_dir(&state.output_dir) else {
        return Ok(());
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let Ok(canonical) = std::fs::canonicalize(&path) else {
            continue;
        };
        if canonical.starts_with(&state.output_dir) {
            std::fs::remove_dir_all(&canonical).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn delete_job_audio(state: State<'_, AppState>, job_id: String) -> Result<(), String> {
    validate_id(&job_id)?;
    let job_dir = state.output_dir.join(&job_id);
    let canonical = std::fs::canonicalize(&job_dir).map_err(|e| e.to_string())?;
    if !canonical.starts_with(&state.output_dir) {
        return Err("path outside allowed directory".to_string());
    }

    // Remove all audio files from work/ — the normalized WAV and any yt-dlp originals.
    const AUDIO_EXTS: &[&str] = &["wav", "m4a", "mp3", "webm", "opus", "ogg", "flac", "aac"];
    let work_dir = canonical.join("work");
    if let Ok(entries) = std::fs::read_dir(&work_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|ext| AUDIO_EXTS.contains(&ext))
            {
                std::fs::remove_file(&path).map_err(|e| e.to_string())?;
            }
        }
    }

    // Reflect the removal in job.json so the app knows audio is gone on next launch.
    let job_file = canonical.join("job.json");
    if job_file.exists() {
        let content = std::fs::read_to_string(&job_file).map_err(|e| e.to_string())?;
        let mut job: serde_json::Value =
            serde_json::from_str(&content).map_err(|e| e.to_string())?;
        job["normalized_audio_path"] = serde_json::Value::Null;
        let updated = serde_json::to_string_pretty(&job).map_err(|e| e.to_string())? + "\n";
        std::fs::write(&job_file, updated).map_err(|e| e.to_string())?;
    }

    Ok(())
}
