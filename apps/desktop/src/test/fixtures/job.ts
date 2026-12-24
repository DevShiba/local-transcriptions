import type { JobMetadata } from "@/lib/types";

export function job(overrides: Partial<JobMetadata> = {}): JobMetadata {
  return {
    id: "job-1",
    status: "completed",
    language: "en",
    input_path: "/audio/a.mp3",
    whisper_cli_path: "/bin/whisper",
    model_path: "/models/base",
    ffmpeg_path: "/bin/ffmpeg",
    created_at: "2026-01-01T00:00:00Z",
    normalized_audio_path: "/data/job-1/work/audio.wav",
    transcript_json_path: "/data/job-1/transcript.json",
    tags: [],
    ...overrides,
  };
}
