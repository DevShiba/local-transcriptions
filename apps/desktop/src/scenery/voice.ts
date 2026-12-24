import type { TranscriptSegment } from "@/lib/types";

/** The segment being said at `ms`, or the last one before it. */
export function segmentAt(segments: TranscriptSegment[], ms: number): number {
  let a = 0;
  let b = segments.length - 1;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (segments[m].start_ms <= ms) a = m;
    else b = m - 1;
  }
  return a;
}

/** The first voice blows from the left, the second from the right, and so on in turn. */
const side = (speaker: string | null) => (Number(speaker?.match(/\d+$/)?.[0] ?? 0) % 2 ? -1 : 1);

/** How loud the voice is at a moment, read from where the words are. */
function loud(segments: TranscriptSegment[], ms: number): number {
  if (ms < 0) return 0;
  const s = segments[segmentAt(segments, ms)];
  if (!s || ms < s.start_ms || ms > s.end_ms) return 0;
  const u = (ms - s.start_ms) / Math.max(1, s.end_ms - s.start_ms);
  const c = s.text[Math.floor(u * s.text.length)] || " ";
  const ends = Math.min(1, (ms - s.start_ms) / 160, (s.end_ms - ms) / 200);
  const open = /[aeiouáéíóúâêôãõäöü]/i.test(c) ? 1 : /[\s,.;:—-]/.test(c) ? 0.12 : 0.55;
  return ends * open * (0.75 + 0.25 * Math.sin(ms / 610 + s.start_ms)) * side(s.speaker);
}

/** `loud`, smoothed over a few hundredths of a second. */
export function swell(segments: TranscriptSegment[], ms: number): number {
  let sum = 0;
  for (let k = -3; k <= 3; k++) sum += loud(segments, ms + k * 70) * (4 - Math.abs(k));
  return sum / 16;
}
