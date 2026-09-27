use std::{
    collections::HashMap,
    env, fmt, fs,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

use crate::{PipelineError, Result};

const DEFAULT_MAX_INPUT_BYTES: u64 = 2 * 1024 * 1024 * 1024;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum AudioQuality {
    #[default]
    Best,
    Medium,
    Low,
}

impl AudioQuality {
    pub fn format_selector(&self) -> &'static str {
        match self {
            Self::Best => "bestaudio/best",
            Self::Medium => "bestaudio[abr<=128]/bestaudio/best",
            Self::Low => "worstaudio/worst",
        }
    }
}

/// A secret that must never reach logs or error messages: `Debug` prints a placeholder.
#[derive(Clone, PartialEq)]
pub struct SecretString(String);

impl SecretString {
    pub fn new(value: String) -> Self {
        Self(value)
    }

    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for SecretString {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("SecretString(<redacted>)")
    }
}

#[derive(Debug, Clone, Default)]
pub struct ConfigOverrides {
    pub input_path: PathBuf,
    pub title: Option<String>,
    pub language: Option<String>,
    pub output_dir: Option<PathBuf>,
    pub ffmpeg_path: Option<String>,
    pub whisper_cli: Option<PathBuf>,
    pub model: Option<PathBuf>,
    pub speakers_file: Option<PathBuf>,
    pub diarize: bool,
    pub num_speakers: Option<u16>,
    pub diarization_model: Option<String>,
    pub python_path: Option<PathBuf>,
    pub threads: Option<u16>,
    pub max_input_bytes: Option<u64>,
    pub ytdlp_url: Option<String>,
    pub audio_quality: AudioQuality,
    pub ytdlp_path: Option<String>,
    pub two_channel: bool,
    /// Hugging Face token for diarization; wins over `HF_TOKEN` from the environment or `.env`.
    pub hf_token: Option<SecretString>,
}

#[derive(Debug, Clone)]
pub struct PipelineConfig {
    pub project_root: PathBuf,
    pub input_path: PathBuf,
    pub title: Option<String>,
    pub language: String,
    pub output_dir: PathBuf,
    pub ffmpeg_path: String,
    pub whisper_cli: PathBuf,
    pub model: PathBuf,
    pub speakers_file: Option<PathBuf>,
    pub diarize: bool,
    pub num_speakers: Option<u16>,
    pub diarization_model: Option<String>,
    pub python_path: Option<PathBuf>,
    pub threads: u16,
    pub max_input_bytes: u64,
    pub ytdlp_url: Option<String>,
    pub audio_quality: AudioQuality,
    pub ytdlp_path: String,
    pub two_channel: bool,
    pub hf_token: Option<SecretString>,
}

#[derive(Debug, Clone)]
pub(crate) struct RuntimeConfig {
    pub ffmpeg_path: String,
    pub whisper_cli: PathBuf,
    pub model: PathBuf,
    pub hf_token_set: bool,
}

impl PipelineConfig {
    pub fn from_sources(project_root: &Path, overrides: ConfigOverrides) -> Result<Self> {
        let env_file = read_dotenv(&project_root.join(".env"))?;

        if overrides.diarize && overrides.speakers_file.is_some() {
            return Err(PipelineError::Config(
                "use either --diarize or --speakers-file, not both".to_owned(),
            ));
        }

        let language = overrides
            .language
            .or_else(|| env_value(&env_file, "TRANSCRIPTION_LANGUAGE"))
            .unwrap_or_else(|| "pt".to_owned());

        const SUPPORTED: &[&str] = &[
            "auto", "en", "pt", "es", "fr", "de", "it", "nl", "pl", "ja", "zh", "ko", "ru", "ar",
            "hi", "tr", "sv", "da", "fi", "nb", "cs", "sk", "ro", "hu", "uk",
        ];
        if !SUPPORTED.contains(&language.as_str()) {
            return Err(PipelineError::Config(format!(
                "unsupported language '{language}'"
            )));
        }

        let output_dir = overrides
            .output_dir
            .or_else(|| env_value(&env_file, "TRANSCRIPTION_OUTPUT_DIR").map(PathBuf::from))
            .unwrap_or_else(|| PathBuf::from("data/runs"));

        let ffmpeg_path = overrides
            .ffmpeg_path
            .or_else(|| env_value(&env_file, "FFMPEG_PATH"))
            .unwrap_or_else(|| default_tool(project_root, "ffmpeg"));

        let whisper_cli = overrides
            .whisper_cli
            .or_else(|| env_value(&env_file, "WHISPER_CLI").map(PathBuf::from))
            .unwrap_or_else(|| default_whisper_cli(project_root));

        let model = overrides
            .model
            .or_else(|| env_value(&env_file, "WHISPER_MODEL").map(PathBuf::from))
            .unwrap_or_else(|| first_existing_path(project_root, model_candidates()));

        let threads = overrides
            .threads
            .or_else(|| parse_env_u16(&env_file, "WHISPER_THREADS"))
            .unwrap_or(8);

        let max_input_bytes = overrides
            .max_input_bytes
            .or_else(|| parse_env_u64(&env_file, "TRANSCRIPTION_MAX_INPUT_BYTES"))
            .unwrap_or(DEFAULT_MAX_INPUT_BYTES);

        let ytdlp_path = overrides
            .ytdlp_path
            .or_else(|| env_value(&env_file, "YTDLP_PATH"))
            .unwrap_or_else(|| default_tool(project_root, "yt-dlp"));

        let diarization_model = overrides
            .diarization_model
            .or_else(|| env_value(&env_file, "PYANNOTE_MODEL"));

        Ok(Self {
            project_root: project_root.to_path_buf(),
            input_path: make_absolute(project_root, &overrides.input_path),
            title: overrides.title,
            language,
            output_dir: make_absolute(project_root, &output_dir),
            ffmpeg_path: resolve_executable(project_root, &ffmpeg_path),
            whisper_cli: make_absolute(project_root, &whisper_cli),
            model: make_absolute(project_root, &model),
            speakers_file: overrides
                .speakers_file
                .as_ref()
                .map(|path| make_absolute(project_root, path)),
            diarize: overrides.diarize,
            num_speakers: overrides.num_speakers,
            diarization_model,
            python_path: overrides
                .python_path
                .as_ref()
                .map(|path| make_absolute(project_root, path)),
            threads,
            max_input_bytes,
            ytdlp_url: overrides.ytdlp_url,
            audio_quality: overrides.audio_quality,
            ytdlp_path: resolve_executable(project_root, &ytdlp_path),
            two_channel: overrides.two_channel,
            hf_token: overrides.hf_token,
        })
    }
}

impl RuntimeConfig {
    pub(crate) fn from_sources(project_root: &Path) -> Result<Self> {
        let env_file = read_dotenv(&project_root.join(".env"))?;

        let ffmpeg_path = env_value(&env_file, "FFMPEG_PATH")
            .unwrap_or_else(|| default_tool(project_root, "ffmpeg"));
        let whisper_cli = env_value(&env_file, "WHISPER_CLI")
            .map(PathBuf::from)
            .unwrap_or_else(|| default_whisper_cli(project_root));
        let model = env_value(&env_file, "WHISPER_MODEL")
            .map(PathBuf::from)
            .unwrap_or_else(|| first_existing_path(project_root, model_candidates()));
        let hf_token_set = env_value(&env_file, "HF_TOKEN").is_some_and(|value| !value.is_empty());

        Ok(Self {
            ffmpeg_path: resolve_executable(project_root, &ffmpeg_path),
            whisper_cli: make_absolute(project_root, &whisper_cli),
            model: make_absolute(project_root, &model),
            hf_token_set,
        })
    }
}

pub fn read_dotenv(path: &Path) -> Result<HashMap<String, String>> {
    if !path.exists() {
        return Ok(HashMap::new());
    }

    let mut values = HashMap::new();
    for raw_line in fs::read_to_string(path)?.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }

        let Some((key, value)) = line.split_once('=') else {
            continue;
        };

        values.insert(key.trim().to_owned(), unquote(value.trim()));
    }

    Ok(values)
}

fn env_value(dotenv: &HashMap<String, String>, key: &str) -> Option<String> {
    env::var(key).ok().or_else(|| dotenv.get(key).cloned())
}

fn parse_env_u16(dotenv: &HashMap<String, String>, key: &str) -> Option<u16> {
    env_value(dotenv, key).and_then(|value| value.parse().ok())
}

fn parse_env_u64(dotenv: &HashMap<String, String>, key: &str) -> Option<u64> {
    env_value(dotenv, key).and_then(|value| value.parse().ok())
}

fn unquote(value: &str) -> String {
    let bytes = value.as_bytes();
    if bytes.len() >= 2
        && ((bytes[0] == b'"' && bytes[bytes.len() - 1] == b'"')
            || (bytes[0] == b'\'' && bytes[bytes.len() - 1] == b'\''))
    {
        value[1..value.len() - 1].to_owned()
    } else {
        value.to_owned()
    }
}

fn normalize_path_text(value: &str) -> String {
    let expanded = expand_home(value);
    // Only a Linux build under WSL receives `C:\...` paths from the Windows host; a native
    // Windows build must keep them as they are.
    if cfg!(windows) {
        return expanded;
    }

    let mut chars = expanded.chars();
    let drive = chars.next();
    let colon = chars.next();
    let slash = chars.next();

    if matches!(colon, Some(':')) && matches!(slash, Some('\\' | '/')) {
        if let Some(drive) = drive {
            let rest = expanded[3..].replace('\\', "/");
            return format!("/mnt/{}/{rest}", drive.to_ascii_lowercase());
        }
    }

    expanded
}

fn expand_home(value: &str) -> String {
    if value == "~" {
        return env::var("HOME").unwrap_or_else(|_| value.to_owned());
    }

    if let Some(rest) = value.strip_prefix("~/") {
        if let Ok(home) = env::var("HOME") {
            return format!("{home}/{rest}");
        }
    }

    value.to_owned()
}

pub(crate) fn make_absolute(project_root: &Path, path: &Path) -> PathBuf {
    let normalized = normalize_path_text(&path.to_string_lossy());
    let path = PathBuf::from(normalized);
    if path.is_absolute() {
        path
    } else {
        project_root.join(path)
    }
}

pub(crate) fn resolve_executable(project_root: &Path, value: &str) -> String {
    let normalized = normalize_path_text(value);
    if !normalized.contains('/') && !normalized.contains('\\') {
        return find_on_path(&normalized)
            .unwrap_or_else(|| PathBuf::from(&normalized))
            .to_string_lossy()
            .into_owned();
    }

    make_absolute(project_root, Path::new(&normalized))
        .to_string_lossy()
        .into_owned()
}

pub fn find_on_path(program: &str) -> Option<PathBuf> {
    let file_name = executable_file_name(program);
    env::var_os("PATH").and_then(|paths| {
        env::split_paths(&paths)
            .map(|path| path.join(&file_name))
            .find(|candidate| candidate.exists())
    })
}

/// `ffmpeg` is `ffmpeg.exe` on Windows; other platforms have no executable suffix.
fn executable_file_name(program: &str) -> String {
    let suffix = env::consts::EXE_SUFFIX;
    if program.to_ascii_lowercase().ends_with(suffix) {
        program.to_owned()
    } else {
        format!("{program}{suffix}")
    }
}

/// A packaged build (the Windows installer) ships its tools under `<runtime root>/bin`.
fn bundled_tool(project_root: &Path, name: &str) -> Option<PathBuf> {
    let path = project_root.join("bin").join(executable_file_name(name));
    path.is_file().then_some(path)
}

/// True when `root` holds a packaged runtime rather than a source checkout.
pub fn is_bundled_runtime(root: &Path) -> bool {
    bundled_tool(root, "whisper-cli").is_some()
}

/// A bundled tool wins over whatever is on PATH, so an installed app never depends on
/// what else happens to be installed on the machine.
pub(crate) fn default_tool(project_root: &Path, name: &str) -> String {
    bundled_tool(project_root, name)
        .map(|path| path.to_string_lossy().into_owned())
        .unwrap_or_else(|| name.to_owned())
}

fn default_whisper_cli(project_root: &Path) -> PathBuf {
    bundled_tool(project_root, "whisper-cli")
        .unwrap_or_else(|| first_existing_path(project_root, whisper_cli_candidates()))
}

fn first_existing_path(project_root: &Path, candidates: &[&str]) -> PathBuf {
    candidates
        .iter()
        .map(PathBuf::from)
        .find(|candidate| make_absolute(project_root, candidate).exists())
        .unwrap_or_else(|| {
            PathBuf::from(
                candidates
                    .first()
                    .copied()
                    .expect("candidates list must not be empty"),
            )
        })
}

fn whisper_cli_candidates() -> &'static [&'static str] {
    &[
        "whisper.cpp-vulkan/build-linux-hip-clang/bin/whisper-cli",
        "whisper.cpp-vulkan/build-linux-vulkan/bin/whisper-cli",
        "whisper.cpp-vulkan/build-linux-cpu/bin/whisper-cli",
        "whisper.cpp-vulkan/build/bin/Release/whisper-cli.exe",
        "whisper.cpp/whisper-cli.exe",
    ]
}

fn model_candidates() -> &'static [&'static str] {
    &[
        "models/whisper/ggml-large-v3-turbo.bin",
        "whisper.cpp/models/ggml-large-v3-turbo.bin",
    ]
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use super::{
        ConfigOverrides, PipelineConfig, SecretString, default_tool, is_bundled_runtime,
        read_dotenv,
    };

    #[test]
    fn reads_dotenv_without_mutating_process_environment() {
        let dir = tempdir().unwrap();
        let env_path = dir.path().join(".env");
        fs::write(
            &env_path,
            "FFMPEG_PATH=ffmpeg\nHF_TOKEN='secret'\n# ignored\nBROKEN\n",
        )
        .unwrap();

        let values = read_dotenv(&env_path).unwrap();

        assert_eq!(values.get("FFMPEG_PATH").unwrap(), "ffmpeg");
        assert_eq!(values.get("HF_TOKEN").unwrap(), "secret");
        assert!(!values.contains_key("BROKEN"));
    }

    #[cfg(not(windows))]
    #[test]
    fn normalizes_windows_drive_paths_for_wsl() {
        assert_eq!(
            super::normalize_path_text("C:\\Users\\miguel\\audio.mp3"),
            "/mnt/c/Users/miguel/audio.mp3"
        );
    }

    #[test]
    fn resolves_plain_executables_from_path_when_available() {
        let resolved = super::resolve_executable(std::path::Path::new("/tmp"), "sh");

        assert!(resolved.ends_with("/sh"));
    }

    #[test]
    fn bundled_tools_win_over_path_lookup() {
        let dir = tempdir().unwrap();
        let bin = dir.path().join("bin");
        fs::create_dir_all(&bin).unwrap();
        let suffix = std::env::consts::EXE_SUFFIX;
        for tool in ["whisper-cli", "ffmpeg", "yt-dlp"] {
            fs::write(bin.join(format!("{tool}{suffix}")), "").unwrap();
        }

        let config = PipelineConfig::from_sources(
            dir.path(),
            ConfigOverrides {
                input_path: "audio.mp3".into(),
                ..Default::default()
            },
        )
        .unwrap();

        assert!(is_bundled_runtime(dir.path()));
        assert_eq!(config.whisper_cli, bin.join(format!("whisper-cli{suffix}")));
        assert_eq!(
            config.ffmpeg_path,
            bin.join(format!("ffmpeg{suffix}")).to_string_lossy()
        );
        assert_eq!(
            config.ytdlp_path,
            bin.join(format!("yt-dlp{suffix}")).to_string_lossy()
        );
    }

    #[test]
    fn secret_string_debug_never_prints_the_value() {
        let secret = SecretString::new("hf_abcdefghijklmnop".to_owned());

        assert_eq!(format!("{secret:?}"), "SecretString(<redacted>)");
        assert_eq!(
            format!("{:?}", Some(secret)),
            "Some(SecretString(<redacted>))"
        );
    }

    #[test]
    fn falls_back_to_path_lookup_without_bundled_tools() {
        let dir = tempdir().unwrap();

        assert!(!is_bundled_runtime(dir.path()));
        assert_eq!(default_tool(dir.path(), "ffmpeg"), "ffmpeg");
    }
}
