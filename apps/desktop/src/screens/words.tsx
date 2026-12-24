import { type JobMetadata, type TranscriptData, timeAgo } from "@/lib/types";

export const many = (n: number, word: string) =>
  `${n} ${n === 1 ? word : word.endsWith("y") ? `${word.slice(0, -1)}ies` : `${word}s`}`;

const length = (ms: number) =>
  ms < 60_000 ? many(Math.round(ms / 1000), "second") : many(Math.round(ms / 60_000), "minute");

/** How long ago, to start a sentence with. */
export function since(iso: string) {
  const ago = timeAgo(iso);
  return ago.charAt(0).toUpperCase() + ago.slice(1);
}

export const durationMs = (data: TranscriptData | null | undefined) =>
  data?.segments[data.segments.length - 1]?.end_ms ?? 0;

/** One line about a recording: how long, how many voices, when. */
export function about(job: JobMetadata, data?: TranscriptData | null): string {
  const ms = durationMs(data);
  const voices = new Set(data?.segments.map((s) => s.speaker).filter(Boolean)).size;
  const what = [ms && length(ms), voices > 1 && many(voices, "voice")].filter(Boolean).join(", ");
  const removed = job.normalized_audio_path ? "" : " The sound was removed.";
  return `${what && `${what}. `}${since(job.completed_at ?? job.created_at)}.${removed}`;
}

export function stageLabel(progress: { stage: string; pct: number } | null): string {
  switch (progress?.stage) {
    case "downloading":
      return "Downloading the sound";
    case "normalizing":
      return "Preparing the sound";
    case "transcribing":
      return progress.pct ? `Writing it down, ${progress.pct}%` : "Writing it down";
    case "diarizing":
      return "Telling the voices apart";
    case "completed":
      return "Finishing";
    default:
      return "Starting";
  }
}

/** A title that never breaks inside a hyphenated word. */
export function Words({ children }: { children: string }) {
  return children.split(/([^\s-]+(?:-[^\s-]+)+)/).map((part, i) =>
    i % 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts of one string never move
      <span key={i} className="whole">
        {part}
      </span>
    ) : (
      part
    )
  );
}
