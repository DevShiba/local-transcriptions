import type { TranscriptSegment } from "@/lib/types";

export interface Paragraph {
  /** Its first phrase. */
  from: number;
  /** Someone else starts speaking here. */
  turn: boolean;
  ids: number[];
}

/**
 * Phrases run on as normal text; a new paragraph starts with a new voice, a pause, or when one
 * gets long.
 */
export function paragraphs(segments: TranscriptSegment[]): Paragraph[] {
  const out: Paragraph[] = [];
  let size = 0;
  segments.forEach((seg, i) => {
    const before = segments[i - 1];
    const turn = !before || seg.speaker !== before.speaker;
    const long = size > 420 && /[.!?]["”]?$/.test(before?.text.trim() ?? "");
    if (turn || seg.start_ms - before.end_ms > 1500 || long) {
      out.push({ from: i, turn, ids: [] });
      size = 0;
    }
    size += seg.text.trim().length;
    out[out.length - 1].ids.push(i);
  });
  return out;
}

/** The phrase being spoken. It shows just before it is heard. */
export function phraseAt(segments: TranscriptSegment[], ms: number): number {
  let at = 0;
  while (segments[at + 1]?.start_ms <= ms + 80) at++;
  return at;
}
