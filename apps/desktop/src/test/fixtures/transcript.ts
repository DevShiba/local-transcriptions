import type { TranscriptData } from "@/lib/types";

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
