import { formatMs, type TranscriptData } from "@/lib/types";

export type ExportFormat = "txt" | "srt" | "vtt" | "json";

export interface ExportOptions {
  timestamps: boolean;
  speakers: boolean;
}

export function formatSpeakerLabel(speaker: string): string {
  const match = /(\d+)$/.exec(speaker);
  if (match) return `Speaker ${Number.parseInt(match[1], 10) + 1}`;
  return speaker;
}

export function resolveDisplayName(
  speaker: string | null,
  names: Record<string, string>
): string | null {
  if (!speaker) return null;
  return names[speaker] || formatSpeakerLabel(speaker);
}

function padded(n: number, digits: number) {
  return String(n).padStart(digits, "0");
}

function msToSrtTimestamp(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1_000);
  const ms_ = ms % 1_000;
  return `${padded(h, 2)}:${padded(m, 2)}:${padded(s, 2)},${padded(ms_, 3)}`;
}

function msToVttTimestamp(ms: number): string {
  return msToSrtTimestamp(ms).replace(",", ".");
}

export function formatAsTxt(
  data: TranscriptData,
  opts: ExportOptions,
  speakerNames: Record<string, string>
): string {
  return data.segments
    .map((seg) => {
      const parts: string[] = [];
      if (opts.timestamps) parts.push(`[${formatMs(seg.start_ms)}]`);
      const label = opts.speakers ? resolveDisplayName(seg.speaker, speakerNames) : null;
      if (label) parts.push(`${label}:`);
      parts.push(seg.text.trim());
      return parts.join(" ");
    })
    .join("\n");
}

export function formatAsSrt(
  data: TranscriptData,
  opts: ExportOptions,
  speakerNames: Record<string, string>
): string {
  return data.segments
    .map((seg, i) => {
      const label = opts.speakers ? resolveDisplayName(seg.speaker, speakerNames) : null;
      const text = label ? `${label}: ${seg.text.trim()}` : seg.text.trim();
      return `${i + 1}\n${msToSrtTimestamp(seg.start_ms)} --> ${msToSrtTimestamp(seg.end_ms)}\n${text}`;
    })
    .join("\n\n");
}

export function formatAsVtt(
  data: TranscriptData,
  opts: ExportOptions,
  speakerNames: Record<string, string>
): string {
  const body = data.segments
    .map((seg) => {
      const label = opts.speakers ? resolveDisplayName(seg.speaker, speakerNames) : null;
      const text = label ? `<v ${label}>${seg.text.trim()}` : seg.text.trim();
      return `${msToVttTimestamp(seg.start_ms)} --> ${msToVttTimestamp(seg.end_ms)}\n${text}`;
    })
    .join("\n\n");
  return `WEBVTT\n\n${body}`;
}

export function formatAsJson(data: TranscriptData, opts: ExportOptions): string {
  const segments = data.segments.map((seg) => {
    const out: Record<string, unknown> = {};
    if (opts.timestamps) {
      out.start_ms = seg.start_ms;
      out.end_ms = seg.end_ms;
    }
    if (opts.speakers && seg.speaker) out.speaker = seg.speaker;
    out.text = seg.text;
    return out;
  });

  const out: Record<string, unknown> = { schema_version: data.schema_version, segments };
  if (opts.speakers && data.speaker_names && Object.keys(data.speaker_names).length > 0) {
    out.speaker_names = data.speaker_names;
  }
  return JSON.stringify(out, null, 2);
}

export const EXPORT_FORMATS: {
  value: ExportFormat;
  label: string;
  ext: string;
  description: string;
}[] = [
  { value: "txt", label: "Plain text", ext: "txt", description: "Simple readable text" },
  { value: "srt", label: "SubRip", ext: "srt", description: "Video subtitle format" },
  { value: "vtt", label: "WebVTT", ext: "vtt", description: "Web subtitle format" },
  { value: "json", label: "JSON", ext: "json", description: "Full structured data" },
];
