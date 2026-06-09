use serde::{Deserialize, Serialize};

use crate::DiarizationResult;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum JobStatus {
    Queued,
    Downloading,
    Normalizing,
    Transcribing,
    Diarizing,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CommandResult {
    pub command: Vec<String>,
    pub elapsed_seconds: f64,
    pub return_code: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stderr: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TranscriptSegment {
    pub start_ms: u64,
    pub end_ms: u64,
    pub text: String,
    pub speaker: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct JobMetadata {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    pub status: JobStatus,
    pub language: String,
    pub input_path: String,
    pub normalized_audio_path: Option<String>,
    pub output_txt_path: Option<String>,
    pub output_srt_path: Option<String>,
    pub transcript_json_path: Option<String>,
    pub speaker_segments_path: Option<String>,
    pub speaker_transcript_path: Option<String>,
    pub whisper_cli_path: String,
    pub model_path: String,
    pub ffmpeg_path: String,
    pub created_at: String,
    pub completed_at: Option<String>,
    pub error: Option<String>,
    pub download_result: Option<CommandResult>,
    pub normalize_result: Option<CommandResult>,
    pub whisper_result: Option<CommandResult>,
    pub diarization_result: Option<DiarizationResult>,
    #[serde(default)]
    pub tags: Vec<String>,
    /// language name → absolute path to translation_{lang}.json
    #[serde(default, skip_serializing_if = "std::collections::HashMap::is_empty")]
    pub translations: std::collections::HashMap<String, String>,
}

impl JobMetadata {
    pub fn mark_failed(&mut self, error: impl Into<String>, completed_at: String) {
        self.status = JobStatus::Failed;
        self.error = Some(error.into());
        self.completed_at = Some(completed_at);
    }
}
