use std::path::PathBuf;

pub struct AppState {
    pub project_root: PathBuf,
    pub output_dir: PathBuf,
    pub ollama_base_url: String,
    pub audio_server_port: u16,
    pub audio_server_token: String,
}

/// Walk up from cwd until a directory containing `.env` is found.
pub fn find_project_root() -> PathBuf {
    let Ok(cwd) = std::env::current_dir() else {
        return PathBuf::from(".");
    };
    let mut current: &std::path::Path = &cwd;
    loop {
        if current.join(".env").exists() {
            return current.to_path_buf();
        }
        match current.parent() {
            Some(parent) if parent != current => current = parent,
            _ => return cwd,
        }
    }
}
