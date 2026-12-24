use std::path::PathBuf;

use serde::Serialize;
use tauri::State;
use tauri_plugin_dialog::DialogExt;
use tokio::sync::oneshot;
use transcription_core::{
    WhisperModelCandidate, list_whisper_models as scan_whisper_models, verify_runtime,
};

use crate::{ollama, secrets, state::AppState};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineStatus {
    whisper_cli_path: String,
    whisper_cli_ok: bool,
    active_model_path: String,
    active_model_ok: bool,
    ytdlp_path: String,
    ytdlp_ok: bool,
    ffmpeg_path: String,
    ffmpeg_ok: bool,
    diarization_python_path: String,
    diarization_python_ok: bool,
    hf_token: HfTokenStatus,
    ollama_ok: bool,
    ollama_url: String,
    hardware_label: String,
    hardware_detail: String,
    recommendations: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HfTokenStatus {
    ok: bool,
    detail: String,
    /// True when the token is stored by the app itself, so the UI offers to remove it.
    saved_in_app: bool,
    store_name: &'static str,
}

impl HfTokenStatus {
    /// The app-stored token wins (it is what diarization jobs receive); `HF_TOKEN` from the
    /// environment or `.env` is the fallback the diarization script reads on its own.
    fn resolve(env_token_set: bool) -> Self {
        let (ok, detail, saved_in_app) = match secrets::read_hf_token() {
            Ok(Some(_)) => (true, format!("Saved in {}", secrets::STORE_NAME), true),
            _ if env_token_set => (
                true,
                "Set through HF_TOKEN (environment or .env)".to_owned(),
                false,
            ),
            Ok(None) => (false, "Not set".to_owned(), false),
            Err(error) => (false, error, false),
        };
        Self {
            ok,
            detail,
            saved_in_app,
            store_name: secrets::STORE_NAME,
        }
    }
}

#[tauri::command]
pub async fn pick_audio_file(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = oneshot::channel::<Option<String>>();

    app.dialog()
        .file()
        .add_filter(
            "Audio",
            &["mp3", "mp4", "wav", "m4a", "ogg", "flac", "webm"],
        )
        .pick_file(move |path| {
            let _ = tx.send(path.map(|p| p.to_string()));
        });

    rx.await.map_err(|_| "dialog closed".to_string())
}

#[tauri::command]
pub async fn save_text_file(
    app: tauri::AppHandle,
    content: String,
    suggested_name: String,
    filter_name: String,
    filter_ext: String,
) -> Result<bool, String> {
    let (tx, rx) = oneshot::channel::<Option<PathBuf>>();
    app.dialog()
        .file()
        .set_file_name(&suggested_name)
        .add_filter(&filter_name, &[filter_ext.as_str()])
        .save_file(move |path| {
            let _ = tx.send(path.map(|p| PathBuf::from(p.to_string())));
        });

    let Some(dest) = rx.await.map_err(|_| "dialog closed".to_string())? else {
        return Ok(false);
    };

    std::fs::write(&dest, content).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn list_whisper_models(
    state: State<'_, AppState>,
) -> Result<Vec<WhisperModelCandidate>, String> {
    scan_whisper_models(&state.project_root).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_pipeline_status(
    state: State<'_, AppState>,
    ollama_base_url: Option<String>,
) -> Result<PipelineStatus, String> {
    let report = verify_runtime(&state.project_root).map_err(|e| e.to_string())?;
    let ollama_url =
        ollama::resolve_local_base_url(ollama_base_url.as_deref(), &state.ollama_base_url)?;
    let ollama_ok = ollama::list_models(&ollama_url).await.is_ok();
    let check = |label: &str| {
        report
            .checks
            .iter()
            .find(|check| check.label == label)
            .cloned()
    };
    let whisper_cli = check("whisper-cli").ok_or("missing whisper-cli status")?;
    let active_model = check("whisper-model").ok_or("missing whisper-model status")?;
    let ffmpeg = check("ffmpeg").ok_or("missing ffmpeg status")?;
    let ytdlp = check("yt-dlp").ok_or("missing yt-dlp status")?;
    let python = check("python").ok_or("missing python status")?;
    let env_hf_token = check("HF_TOKEN").ok_or("missing HF_TOKEN status")?;

    let mut recommendations = report.recommendations.clone();
    if !ollama_ok {
        recommendations
            .push("Start Ollama or update OLLAMA_BASE_URL before generating summaries.".to_owned());
    }

    Ok(PipelineStatus {
        whisper_cli_path: whisper_cli.detail,
        whisper_cli_ok: whisper_cli.ok,
        active_model_path: active_model.detail,
        active_model_ok: active_model.ok,
        ytdlp_path: ytdlp.detail,
        ytdlp_ok: ytdlp.ok,
        ffmpeg_path: ffmpeg.detail,
        ffmpeg_ok: ffmpeg.ok,
        diarization_python_path: python.detail,
        diarization_python_ok: python.ok,
        hf_token: HfTokenStatus::resolve(env_hf_token.ok),
        ollama_ok,
        ollama_url,
        hardware_label: format!(
            "{} / {} - {} ({})",
            report.hardware.os,
            report.hardware.arch,
            report.hardware.gpu_name,
            report.hardware.gpu_backend
        ),
        hardware_detail: report.hardware.detail,
        recommendations,
    })
}

#[tauri::command]
pub async fn list_ollama_models(
    state: State<'_, AppState>,
    ollama_base_url: Option<String>,
) -> Result<Vec<String>, String> {
    let base_url =
        ollama::resolve_local_base_url(ollama_base_url.as_deref(), &state.ollama_base_url)?;
    ollama::list_models(&base_url).await
}

/// Whether the Ollama the app would ask is this computer. With no address in the settings it
/// is the one the app was started with, which the screens cannot see.
#[tauri::command]
pub fn ollama_is_here(
    state: State<'_, AppState>,
    ollama_base_url: Option<String>,
) -> Result<bool, String> {
    let base_url =
        ollama::resolve_local_base_url(ollama_base_url.as_deref(), &state.ollama_base_url)?;
    Ok(ollama::is_loopback(&base_url))
}

/// Write-only by design: there is no command that returns the stored token.
#[tauri::command]
pub async fn save_hf_token(token: String) -> Result<(), String> {
    secrets::store_hf_token(&token)
}

#[tauri::command]
pub async fn remove_hf_token() -> Result<(), String> {
    secrets::delete_hf_token()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioServerConfig {
    pub port: u16,
    pub token: String,
}

#[tauri::command]
pub fn get_audio_server_config(state: State<'_, AppState>) -> AudioServerConfig {
    AudioServerConfig {
        port: state.audio_server_port,
        token: state.audio_server_token.clone(),
    }
}
