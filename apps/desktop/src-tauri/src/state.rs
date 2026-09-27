use std::path::{Path, PathBuf};

use transcription_core::is_bundled_runtime;

pub struct AppState {
    pub project_root: PathBuf,
    pub output_dir: PathBuf,
    pub ollama_base_url: String,
    pub audio_server_port: u16,
    pub audio_server_token: String,
}

/// The directory tools, models and `.env` resolve against: the bundled resources of an
/// installed app, otherwise the source checkout (the nearest ancestor of cwd with a `.env`).
pub fn resolve_runtime_root(resource_dir: Option<PathBuf>) -> PathBuf {
    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    resource_dir
        // Tauri returns the Windows resource dir as `\\?\C:\...`; every tool path derives
        // from it, so strip the verbatim prefix here once.
        .map(|dir| dunce::simplified(&dir).to_path_buf())
        .filter(|dir| is_bundled_runtime(dir))
        .or_else(|| {
            cwd.ancestors()
                .find(|dir| dir.join(".env").exists())
                .map(Path::to_path_buf)
        })
        .unwrap_or(cwd)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use super::resolve_runtime_root;

    #[test]
    fn prefers_resource_dir_holding_a_bundled_runtime() {
        let dir = tempdir().unwrap();
        let bin = dir.path().join("bin");
        fs::create_dir_all(&bin).unwrap();
        fs::write(
            bin.join(format!("whisper-cli{}", std::env::consts::EXE_SUFFIX)),
            "",
        )
        .unwrap();

        assert_eq!(
            resolve_runtime_root(Some(dir.path().to_path_buf())),
            dir.path()
        );
    }

    #[test]
    fn ignores_resource_dir_without_bundled_tools() {
        let dir = tempdir().unwrap();

        assert_ne!(
            resolve_runtime_root(Some(dir.path().to_path_buf())),
            dir.path()
        );
    }
}
