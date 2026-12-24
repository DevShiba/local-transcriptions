mod audio_server;
mod commands;
mod jobs;
mod ollama;
mod secrets;
mod state;
mod summary;

use tauri::{Emitter, Manager};
use transcription_core::read_dotenv;

use state::{AppState, resolve_runtime_root};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let project_root = resolve_runtime_root(app.path().resource_dir().ok());
            tracing::info!(project_root = %project_root.display(), "resolved project root");

            let output_dir = app
                .path()
                .app_data_dir()
                .map(|d| d.join("runs"))
                .unwrap_or_else(|_| project_root.join("data/runs"));
            std::fs::create_dir_all(&output_dir)?;
            // Every path check compares a canonical path against this prefix. `dunce` returns
            // `C:\...` where `std::fs::canonicalize` returns `\\?\C:\...` on Windows, and the
            // two forms never prefix-match.
            let output_dir = dunce::canonicalize(&output_dir)?;

            let audio_cfg = audio_server::start(output_dir.clone())
                .map_err(|e| format!("failed to start audio server: {e}"))?;

            let env = read_dotenv(&project_root.join(".env")).unwrap_or_default();
            let ollama_base_url = env
                .get("OLLAMA_BASE_URL")
                .cloned()
                .unwrap_or_else(|| "http://localhost:11434".to_string());

            app.manage(AppState {
                project_root,
                output_dir,
                ollama_base_url,
                audio_server_port: audio_cfg.port,
                audio_server_token: audio_cfg.token,
            });

            // Emit real file paths from native drag-drop to the frontend
            if let Some(win) = app.get_webview_window("main") {
                let win_clone = win.clone();
                win.on_window_event(move |event| {
                    if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop {
                        paths, ..
                    }) = event
                    {
                        if let Some(path) = paths.first() {
                            let _ =
                                win_clone.emit("file:dropped", path.to_string_lossy().to_string());
                        }
                    }
                });
            }

            Ok(())
        })
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .invoke_handler(tauri::generate_handler![
            commands::system::pick_audio_file,
            commands::system::save_text_file,
            commands::system::list_whisper_models,
            commands::system::get_pipeline_status,
            commands::system::list_ollama_models,
            commands::system::ollama_is_here,
            commands::system::get_audio_server_config,
            commands::system::save_hf_token,
            commands::system::remove_hf_token,
            commands::jobs::load_jobs,
            commands::jobs::update_job_tags,
            commands::jobs::update_job_title,
            commands::jobs::delete_job,
            commands::jobs::delete_all_jobs,
            commands::jobs::delete_job_audio,
            commands::transcription::start_transcription,
            commands::transcription::read_transcript,
            commands::transcription::save_transcript,
            commands::transcription::export_transcript,
            commands::transcription::translate_transcript,
            commands::summaries::generate_summary,
            commands::summaries::load_summaries,
            commands::summaries::load_all_summaries,
            commands::summaries::delete_summary,
            commands::summaries::export_summary,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
