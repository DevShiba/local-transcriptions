export type JobStatus =
  | "queued"
  | "downloading"
  | "normalizing"
  | "transcribing"
  | "diarizing"
  | "completed"
  | "failed";

export type AudioQuality = "best" | "medium" | "low";

export interface JobMetadata {
  id: string;
  title?: string;
  status: JobStatus;
  language: string;
  input_path: string;
  normalized_audio_path?: string;
  output_txt_path?: string;
  output_srt_path?: string;
  transcript_json_path?: string;
  speaker_segments_path?: string;
  speaker_transcript_path?: string;
  whisper_cli_path: string;
  model_path: string;
  ffmpeg_path: string;
  created_at: string;
  completed_at?: string;
  error?: string;
  tags: string[];
  /** language name → absolute path to translation_{lang}.json */
  translations?: Record<string, string>;
}

export interface TranscriptSegment {
  start_ms: number;
  end_ms: number;
  text: string;
  speaker: string | null;
}

export interface TranscriptData {
  schema_version: number;
  job_id: string;
  language: string;
  input_path: string;
  speaker_names?: Record<string, string>;
  segments: TranscriptSegment[];
}

export interface Summary {
  id: string;
  job_ids: string[];
  prompt: string;
  language: string;
  model: string;
  content: string;
  created_at: string;
}

export function displayName(job: JobMetadata): string {
  if (job.title) return job.title;
  const filename = job.input_path.split(/[\\/]/).pop() ?? job.input_path;
  return filename.replace(/\.[^.]+$/, "");
}

export function formatMs(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
