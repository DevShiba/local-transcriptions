import { formatMs, type TranscriptData } from "@/lib/types";
import type { CopyFormat } from "@/store/settings";

export type ExportFormat = "txt" | "srt" | "vtt" | "json";

export interface ExportOptions {
  timestamps: boolean;
  speakers: boolean;
}

export function formatSpeakerLabel(speaker: string): string {
  const match = /(\d+)$/.exec(speaker);
  if (match) return `Voice ${Number.parseInt(match[1], 10) + 1}`;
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

export const EXPORT_FORMATS: { value: ExportFormat; label: string; description: string }[] = [
  { value: "txt", label: "Text", description: "To read or paste" },
  { value: "srt", label: "Subtitles", description: "For most video players" },
  { value: "vtt", label: "Web subtitles", description: "For video on a web page" },
  { value: "json", label: "Data", description: "For other programs" },
];

/** Subtitle files are made of times; only the others can go without. */
export const hasTimeChoice = (format: ExportFormat) => format === "txt" || format === "json";

export function formatTranscript(
  format: ExportFormat,
  data: TranscriptData,
  opts: ExportOptions
): string {
  const names = data.speaker_names ?? {};
  if (format === "srt") return formatAsSrt(data, opts, names);
  if (format === "vtt") return formatAsVtt(data, opts, names);
  if (format === "json") return formatAsJson(data, opts);
  return formatAsTxt(data, opts, names);
}

export function exportName(title: string, language: string, format: ExportFormat): string {
  const base = title
    .replace(/[<>:"/\\|?*]/g, "_")
    .slice(0, 60)
    .trim();
  return `${base}${language && ` (${language})`}.${format}`;
}

/** What Copy puts on the clipboard. */
export function copyText(data: TranscriptData, format: CopyFormat, times: boolean): string {
  const names = data.speaker_names ?? {};
  if (format === "text") return formatAsTxt(data, { timestamps: times, speakers: true }, names);
  return JSON.stringify(
    data.segments.map((seg) => {
      const speaker = resolveDisplayName(seg.speaker, names);
      return {
        ...(times ? { timestamp: formatMs(seg.start_ms) } : {}),
        ...(speaker ? { speaker } : {}),
        text: seg.text.trim(),
      };
    }),
    null,
    2
  );
}

/** A translation gives the words; who speaks, their names and when stay the recording's own. */
export function withText(data: TranscriptData, translation: TranscriptData): TranscriptData {
  return {
    ...data,
    segments: data.segments.map((seg, i) => ({
      ...seg,
      text: translation.segments[i]?.text ?? seg.text,
    })),
  };
}
