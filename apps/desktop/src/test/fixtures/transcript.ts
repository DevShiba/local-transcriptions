import type { JobMetadata, TranscriptData } from "@/lib/types";

export const sampleTranscript: TranscriptData = {
  schema_version: 1,
  job_id: "job-1",
  language: "en",
  input_path: "/audio/test.mp3",
  speaker_names: { SPEAKER_0: "Alice", SPEAKER_1: "Bob" },
  segments: [
    { start_ms: 0, end_ms: 2_000, text: "Hello world", speaker: "SPEAKER_0" },
    { start_ms: 2_000, end_ms: 4_000, text: "How are you today", speaker: "SPEAKER_1" },
    { start_ms: 4_000, end_ms: 6_000, text: "I am fine thanks", speaker: "SPEAKER_0" },
  ],
};

export const sampleJob: JobMetadata = {
  id: "job-1",
  title: "Test Recording",
  status: "completed",
  language: "en",
  input_path: "/audio/test.mp3",
  transcript_json_path: "/transcripts/job-1.json",
  normalized_audio_path: "/audio/normalized.wav",
  whisper_cli_path: "/usr/local/bin/whisper",
  model_path: "/models/base.en",
  ffmpeg_path: "/usr/bin/ffmpeg",
  created_at: "2024-01-01T00:00:00Z",
  tags: ["work", "meeting"],
};
