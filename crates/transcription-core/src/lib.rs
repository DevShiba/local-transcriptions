mod config;
mod diarization;
mod error;
mod metadata;
mod pipeline;
mod process;
mod speakers;
mod srt;
mod time;
mod verify;

pub use config::{
    AudioQuality, ConfigOverrides, PipelineConfig, SecretString, find_on_path, is_bundled_runtime,
    read_dotenv,
};
pub use diarization::{
    DiarizationConfig, DiarizationProvider, DiarizationResult, SpeakerTurn, diarize,
};
pub use error::{PipelineError, Result};
pub use metadata::{CommandResult, JobMetadata, JobStatus, TranscriptSegment};
pub use pipeline::{transcribe, transcribe_with_progress};
pub use verify::{
    HardwareReport, RuntimeCheck, RuntimeReport, WhisperModelCandidate, list_whisper_models,
    verify_runtime,
};
