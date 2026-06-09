use std::path::PathBuf;

use thiserror::Error;

pub type Result<T> = std::result::Result<T, PipelineError>;

#[derive(Debug, Error)]
pub enum PipelineError {
    #[error("{0}")]
    Config(String),

    #[error("input file not found: {0}")]
    InputNotFound(PathBuf),

    #[error("input path is not a file: {0}")]
    InputNotFile(PathBuf),

    #[error("input file is empty: {0}")]
    InputEmpty(PathBuf),

    #[error("input file is too large: {size} bytes exceeds limit of {limit} bytes")]
    InputTooLarge { size: u64, limit: u64 },

    #[error("ffmpeg was not found. Install ffmpeg in WSL or set FFMPEG_PATH")]
    FfmpegNotFound,

    #[error("whisper-cli was not found: {0}")]
    WhisperCliNotFound(PathBuf),

    #[error("whisper-cli is not executable from WSL: {0}")]
    WhisperCliNotExecutable(PathBuf),

    #[error("whisper model was not found: {0}")]
    ModelNotFound(PathBuf),

    #[error("speaker segments file not found: {0}")]
    SpeakersFileNotFound(PathBuf),

    #[error("diarization provider is not available: {0}")]
    DiarizationProviderUnavailable(String),

    #[error("failed to start command: {program} ({source})")]
    CommandStart {
        program: String,
        source: std::io::Error,
    },

    #[error("command failed with exit code {code}: {program}")]
    CommandFailed { program: String, code: i32 },

    #[error("yt-dlp was not found. Install it with: pip install yt-dlp")]
    YtDlpNotFound,

    #[error("download failed: {0}")]
    YtDlpFailed(String),

    #[error("whisper-cli finished but expected TXT/SRT outputs are missing")]
    MissingWhisperOutputs,

    #[error("invalid SRT timestamp: {0}")]
    InvalidSrtTimestamp(String),

    #[error(transparent)]
    Io(#[from] std::io::Error),

    #[error(transparent)]
    Json(#[from] serde_json::Error),
}
