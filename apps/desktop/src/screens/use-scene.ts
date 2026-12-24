import { useMemo } from "react";
import { audio, usePlayer } from "@/features/transcription/hooks/use-audio-player";
import { useNewJobStore } from "@/features/transcription/store";
import { useSummaries } from "@/features/transcription/summaries";
import { useTranscripts } from "@/features/transcription/transcripts";
import { placeFor } from "@/scenery/places";
import type { PageColour, Scene } from "@/scenery/scenery";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { type Theme, useSettingsStore } from "@/store/settings";
import { dayFor, placeOf } from "./place";
import { useShownJob } from "./use-shown-job";

/** The bar of recordings along the bottom, in CSS pixels, as app.css draws it. */
const SHELF = 176;

const PAGE: Record<Theme, PageColour> = { light: "light", dark: "dark", system: "sky" };

/** What is being heard right now. */
const voice: Scene["voice"] = () => {
  if (audio.paused) return null;
  const { path } = usePlayer.getState();
  const job = useJobsStore.getState().jobs.find((j) => j.normalized_audio_path === path);
  const text = job?.transcript_json_path;
  const data = text ? useTranscripts.getState().byPath[text] : null;
  return data ? { segments: data.segments, ms: audio.currentTime * 1000 } : null;
};

/** How much of the window the open page takes; one that covers it all moves nothing. */
const beside: Scene["beside"] = () => {
  const width = document.getElementById("page")?.offsetWidth ?? 0;
  return width > innerWidth - 80 ? 0 : width / innerWidth;
};

export function useScene(): Scene {
  const view = useAppStore((s) => s.view);
  const writing = useAppStore((s) => s.writing > 0);
  const shown = useShownJob();
  // The summaries page shows the place of the recording it is about.
  const about = useSummaries(
    (s) =>
      s.form?.recordings[0] ??
      s.list?.find((x) => x.id === s.open)?.job_ids[0] ??
      s.writing?.recordings[0]
  );
  const summarised = useJobsStore((s) => s.jobs.find((j) => j.id === about));
  const job = (view === "summaries" && summarised) || shown;
  const places = useSettingsStore((s) => s.places);
  const movement = useSettingsStore((s) => s.movement);
  const theme = useSettingsStore((s) => s.theme);
  const progress = useNewJobStore((s) => s.progress);
  const running = useNewJobStore((s) => s.running);
  const waiting = useNewJobStore((s) => s.placeKey);

  const made = view === "job" && running ? running.place : null;
  const coming = view === "new" || view === "job" || !job;
  const place = made ? placeFor(made) : coming ? placeFor(waiting) : placeOf(job, places);
  const day = dayFor(view, progress, !!job);
  const busy = !!running || writing;
  const covered = view === "find";
  const page = PAGE[theme];

  return useMemo(
    () => ({ place, day, voice, busy, covered, movement, page, beside, shelf: SHELF }),
    [place, day, busy, covered, movement, page]
  );
}
