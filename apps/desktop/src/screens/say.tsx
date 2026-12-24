import { useEffect, useState } from "react";
import { formatSpeakerLabel } from "@/features/transcription/export-utils";
import { usePlayer } from "@/features/transcription/hooks/use-audio-player";
import { phraseAt } from "@/features/transcription/paragraphs";
import { again } from "@/features/transcription/recordings";
import { useNewJobStore } from "@/features/transcription/store";
import { useTranscripts } from "@/features/transcription/transcripts";
import { displayName, type JobMetadata, type TranscriptData } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { NewRecording } from "./new-recording";
import { isFailed } from "./place";
import { PlayButton, Player } from "./player";
import { RecordingMenu } from "./recording-menu";
import { useShownJob } from "./use-shown-job";
import { about, durationMs, stageLabel, Words } from "./words";

/** While mist closes over the old place, the words of the old recording stay and fade. */
function useThroughMist(id: string | undefined, moves: boolean): [string | undefined, boolean] {
  const [held, setHeld] = useState(id);
  const off = moves && !!held && !!id && held !== id;

  useEffect(() => {
    if (!off) return setHeld(id);
    const timer = setTimeout(() => setHeld(id), 700);
    return () => clearTimeout(timer);
  }, [id, off]);

  return [off ? held : id, off];
}

/** The words that stand in the sky. */
export function Say() {
  const view = useAppStore((s) => s.view);
  const movement = useSettingsStore((s) => s.movement);
  const shown = useShownJob();
  const moves =
    view === "main" &&
    movement !== "never" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [id, off] = useThroughMist(shown?.id, moves);
  const job = useJobsStore((s) => s.jobs.find((j) => j.id === id)) ?? shown;

  return (
    <section id="say" key={view} className={`${view} show${off ? " off" : ""}`}>
      {view === "new" && <NewRecording />}
      {view === "job" && <Working />}
      {view === "main" && (job ? <Recording key={job.id} job={job} /> : <Nothing />)}
    </section>
  );
}

function Nothing() {
  const go = useAppStore((s) => s.go);
  const running = useNewJobStore((s) => s.running);
  return (
    <>
      <h1>Nothing here yet</h1>
      <p className="meta">Your first recording will get a place of its own.</p>
      <div className="do">
        <button type="button" className="pill" onClick={() => go(running ? "job" : "new")}>
          New recording
        </button>
      </div>
    </>
  );
}

function Working() {
  const running = useNewJobStore((s) => s.running);
  const progress = useNewJobStore((s) => s.progress);
  if (!running) return null;
  return (
    <>
      <h1>
        <Words>{running.title}</Words>
      </h1>
      <p className="meta">{stageLabel(progress)}. You can look at other recordings meanwhile.</p>
    </>
  );
}

function Recording({ job }: { job: JobMetadata }) {
  const data = useTranscripts((s) => s.byPath[job.transcript_json_path ?? ""]);
  const sound = usePlayer();
  const running = useNewJobStore((s) => s.running);
  const show = useAppStore((s) => s.show);
  const title = (
    <h1>
      <Words>{displayName(job)}</Words>
    </h1>
  );
  const more = <RecordingMenu job={job} />;

  if (isFailed(job)) {
    return (
      <>
        {title}
        <p className="meta reason">
          {job.status === "failed"
            ? (job.error ?? "It could not be transcribed.")
            : "It was never finished."}
        </p>
        <div className="do">
          {!running && (
            <button type="button" className="pill" onClick={() => again(job)}>
              Try again
            </button>
          )}
          {more}
        </div>
      </>
    );
  }

  const here = sound.path === job.normalized_audio_path;
  const lost = !!job.normalized_audio_path && here && sound.hasError;
  const heard = !!job.normalized_audio_path && !lost && !!data?.segments.length;
  const speaking = heard && here && (sound.isPlaying || sound.currentTime > 0);
  const buttons = (
    <div className="do">
      {heard && <PlayButton />}
      {job.transcript_json_path && (
        <button
          type="button"
          className={heard ? "pill line" : "pill"}
          onClick={() => show(job.id, "text")}
        >
          Read the text
        </button>
      )}
      {more}
    </div>
  );

  // One shape for both states, so that the buttons, and a menu or dialog open from one of
  // them, are not mounted anew when speaking starts or stops.
  return (
    <>
      {speaking && data ? (
        <Line job={job} data={data} seconds={sound.currentTime} />
      ) : (
        <>
          {title}
          <p className="meta">{about(job, data)}</p>
          {lost && (
            <p className="meta" role="alert">
              Audio file not found.
            </p>
          )}
        </>
      )}
      {buttons}
      {speaking && data && <Player length={durationMs(data) / 1000} />}
    </>
  );
}

/** The phrase being spoken, and who says it. */
function Line({ job, data, seconds }: { job: JobMetadata; data: TranscriptData; seconds: number }) {
  const at = phraseAt(data.segments, seconds * 1000);
  const { speaker, text } = data.segments[at];
  return (
    <>
      <p className="who">
        {speaker ? data.speaker_names?.[speaker] || formatSpeakerLabel(speaker) : displayName(job)}
      </p>
      <blockquote key={at} className="in">
        {text.trim()}
      </blockquote>
    </>
  );
}
