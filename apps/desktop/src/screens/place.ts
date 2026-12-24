import type { JobMetadata } from "@/lib/types";
import { FOG, placeFor } from "@/scenery/places";
import { NIGHT } from "@/scenery/scenery";
import type { Place } from "@/scenery/types";
import type { View } from "@/store/app";

/** Failed, or left unfinished when the app was closed: there is no text to show. */
export const isFailed = (job: JobMetadata) => job.status !== "completed";

export function placeOf(job: JobMetadata, places: Record<string, string>): Place {
  return isFailed(job) ? FOG : placeFor(places[job.id] ?? job.id);
}

/**
 * How light the picture is. A new recording waits at night and turns to day as it is written
 * down; with nothing recorded yet it is night too.
 */
export function dayFor(
  view: View,
  progress: { stage: string; pct: number } | null,
  hasRecordings: boolean
): number {
  if (view === "new") return NIGHT;
  if (view !== "job") return hasRecordings ? 1 : NIGHT;
  if (progress?.stage === "transcribing") return NIGHT + ((1 - NIGHT) * progress.pct) / 100;
  return progress?.stage === "diarizing" || progress?.stage === "completed" ? 1 : NIGHT;
}
