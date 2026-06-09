use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::State;
use tauri_plugin_dialog::DialogExt;
use tokio::sync::oneshot;
use transcription_core::{find_on_path, read_dotenv};

use crate::{ollama, state::AppState};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WhisperModel {
    name: String,
    path: String,
    size_mb: u64,
    active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineStatus {
    whisper_cli_path: String,
    whisper_cli_ok: bool,
    active_model_path: String,
    active_model_ok: bool,
    ffmpeg_path: String,
    ffmpeg_ok: bool,
    diarization_python_ok: bool,
    diarization_hf_token_ok: bool,
    ollama_ok: bool,
    ollama_url: String,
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
pub async fn list_whisper_models(state: State<'_, AppState>) -> Result<Vec<WhisperModel>, String> {
    let root = &state.project_root;
    let env = read_dotenv(&root.join(".env")).unwrap_or_default();

    let active_path = env
        .get("WHISPER_MODEL")
        .map(PathBuf::from)
        .map(|p| if p.is_absolute() { p } else { root.join(&p) });

    let scan_dirs = [
        root.join("models").join("whisper"),
        root.join("whisper.cpp").join("models"),
    ];

    let mut models: Vec<WhisperModel> = Vec::new();
    for dir in &scan_dirs {
        let Ok(entries) = std::fs::read_dir(dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("bin") {
                continue;
            }
            let size_mb = path.metadata().map(|m| m.len() / 1_048_576).unwrap_or(0);
            let name = path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned();
            let rel = path
                .strip_prefix(root)
                .unwrap_or(&path)
                .to_string_lossy()
                .into_owned();
            let active = active_path.as_deref().is_some_and(|a| a == path);
            models.push(WhisperModel {
                name,
                path: rel,
                size_mb,
                active,
            });
        }
    }

    models.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(models)
}

#[tauri::command]
pub async fn get_pipeline_status(state: State<'_, AppState>) -> Result<PipelineStatus, String> {
    let root = &state.project_root;
    let env = read_dotenv(&root.join(".env")).unwrap_or_default();

    let whisper_cli_candidates = [
        "whisper.cpp-vulkan/build-linux-hip-clang/bin/whisper-cli",
        "whisper.cpp-vulkan/build-linux-vulkan/bin/whisper-cli",
        "whisper.cpp-vulkan/build-linux-cpu/bin/whisper-cli",
        "whisper.cpp-vulkan/build/bin/Release/whisper-cli.exe",
        "whisper.cpp/whisper-cli.exe",
    ];

    let whisper_cli_path = env
        .get("WHISPER_CLI")
        .map(|s| {
            let p = PathBuf::from(s);
            if p.is_absolute() { p } else { root.join(p) }
        })
        .or_else(|| {
            whisper_cli_candidates
                .iter()
                .map(|c| root.join(c))
                .find(|p| p.exists())
        })
        .unwrap_or_else(|| root.join(whisper_cli_candidates[0]));

    let whisper_cli_ok = whisper_cli_path.exists();

    let model_path = env
        .get("WHISPER_MODEL")
        .map(|s| {
            let p = PathBuf::from(s);
            if p.is_absolute() { p } else { root.join(p) }
        })
        .or_else(|| {
            [
                "models/whisper/ggml-large-v3-turbo.bin",
                "whisper.cpp/models/ggml-large-v3-turbo.bin",
            ]
            .iter()
            .map(|c| root.join(c))
            .find(|p| p.exists())
        })
        .unwrap_or_else(|| root.join("models/whisper/ggml-large-v3-turbo.bin"));

    let active_model_ok = model_path.exists();

    let ffmpeg_value = env
        .get("FFMPEG_PATH")
        .cloned()
        .unwrap_or_else(|| "ffmpeg".to_owned());
    let (ffmpeg_path, ffmpeg_ok) = if ffmpeg_value.contains('/') || ffmpeg_value.contains('\\') {
        let p = if Path::new(&ffmpeg_value).is_absolute() {
            PathBuf::from(&ffmpeg_value)
        } else {
            root.join(&ffmpeg_value)
        };
        let ok = p.exists();
        (p.to_string_lossy().into_owned(), ok)
    } else {
        let found = find_on_path(&ffmpeg_value);
        let ok = found.is_some();
        let display = found
            .map(|p| p.to_string_lossy().into_owned())
            .unwrap_or(ffmpeg_value);
        (display, ok)
    };

    let python_candidates = [".venv/bin/python", ".venv/bin/python3", "venv/bin/python"];
    let diarization_python_ok = env
        .get("PYTHON_PATH")
        .map(PathBuf::from)
        .or_else(|| {
            python_candidates
                .iter()
                .map(|c| root.join(c))
                .find(|p| p.exists())
        })
        .is_some_and(|p| p.exists());

    let diarization_hf_token_ok = env.get("HF_TOKEN").is_some_and(|v| !v.is_empty());

    let ollama_url = state.ollama_base_url.clone();
    let ollama_ok = ollama::list_models(&ollama_url).await.is_ok();

    Ok(PipelineStatus {
        whisper_cli_path: whisper_cli_path.to_string_lossy().into_owned(),
        whisper_cli_ok,
        active_model_path: model_path.to_string_lossy().into_owned(),
        active_model_ok,
        ffmpeg_path,
        ffmpeg_ok,
        diarization_python_ok,
        diarization_hf_token_ok,
        ollama_ok,
        ollama_url,
    })
}

#[tauri::command]
pub async fn list_ollama_models(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    ollama::list_models(&state.ollama_base_url).await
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
