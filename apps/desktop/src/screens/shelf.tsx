import { useLayoutEffect, useRef } from "react";
import { useNewJobStore } from "@/features/transcription/store";
import { displayName } from "@/lib/types";
import { PlacePicture } from "@/scenery/Landscape";
import { placeFor } from "@/scenery/places";
import { useAppStore, type View } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { dayFor, placeOf } from "./place";
import { useShownJob } from "./use-shown-job";
import { stageLabel } from "./words";

const PLACES: [View, string][] = [
  ["find", "Find"],
  ["summaries", "Summaries"],
  ["settings", "Settings"],
];

/** The recordings standing on the ground along the bottom. */
export function Shelf() {
  const view = useAppStore((s) => s.view);
  const { go, show } = useAppStore.getState();
  const jobs = useJobsStore((s) => s.jobs);
  const shown = useShownJob();
  const places = useSettingsStore((s) => s.places);
  const running = useNewJobStore((s) => s.running);
  const progress = useNewJobStore((s) => s.progress);
  const row = useRef<HTMLDivElement>(null);

  const slim = view === "find" || view === "new" || (view === "job" && !jobs.length);
  const current = view === "job" || view === "new" ? undefined : shown?.id;
  // The job's small picture brightens in a dozen steps, not at every percent.
  const day = Math.round(dayFor("job", progress, true) * 12) / 12;
  const size = slim ? { width: 148, height: 92 } : {};

  // Brings the current recording into sight, without scrolling anything but the row.
  useLayoutEffect(() => {
    const list = row.current;
    const card = list?.querySelector<HTMLElement>(`[data-id="${current}"]`);
    if (!list || !card || slim) return;
    const start = card.offsetLeft - list.offsetLeft;
    const end = start + card.offsetWidth + 54;
    if (start < list.scrollLeft) list.scrollLeft = start - 30;
    else if (end > list.scrollLeft + list.clientWidth) list.scrollLeft = end - list.clientWidth;
  }, [current, slim]);

  return (
    <footer id="shelf" className={slim ? "slim" : ""}>
      <button id="new" type="button" onClick={() => go(running ? "job" : "new")}>
        <b>{running ? "Working" : "New"}</b>
        <span>{running ? "One recording at a time" : "Drop a file or paste a link"}</span>
      </button>
      {/* biome-ignore lint/a11y/useSemanticElements: the design styles this group as the row */}
      <div
        id="row"
        role="group"
        aria-label="Recordings"
        ref={row}
        onWheel={(e) => {
          e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {running && view !== "new" && (
          <button
            type="button"
            data-id="job"
            aria-current={view === "job" || undefined}
            title={running.title}
            onClick={() => go("job")}
          >
            <PlacePicture place={placeFor(running.place)} day={day} {...size} />
            <span>{stageLabel(progress)}</span>
          </button>
        )}
        {(slim ? (shown ? [shown] : []) : jobs).map((job) => (
          <button
            key={job.id}
            type="button"
            data-id={job.id}
            aria-current={job.id === current || undefined}
            title={displayName(job)}
            onClick={() =>
              show(job.id, view === "text" && job.transcript_json_path ? "text" : "main")
            }
          >
            <PlacePicture place={placeOf(job, places)} {...size} />
            <span>{displayName(job)}</span>
          </button>
        ))}
      </div>
      <nav id="places" aria-label="Places">
        {PLACES.map(([to, name]) => (
          <button
            key={to}
            type="button"
            aria-current={view === to || undefined}
            onClick={() => go(view === to ? "main" : to)}
          >
            {name}
          </button>
        ))}
      </nav>
    </footer>
  );
}
