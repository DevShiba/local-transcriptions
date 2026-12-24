import { useEffect, useState } from "react";
import { removeAll } from "@/features/transcription/recordings";
import { useNewJobStore } from "@/features/transcription/store";
import { highlightText } from "@/features/transcription/transcript-utils";
import { loadTranscript, useTranscripts } from "@/features/transcription/transcripts";
import { displayName, formatMs, type JobMetadata, type TranscriptData } from "@/lib/types";
import { matchesQuery, normalize } from "@/lib/utils";
import { PlacePicture } from "@/scenery/Landscape";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { Ask } from "./ask";
import { isFailed, placeOf } from "./place";
import { about, durationMs, many } from "./words";

/** Longer recordings get a wider picture. */
function shape(data: TranscriptData | null | undefined) {
  const ms = durationMs(data);
  return !ms ? 1.6 : ms < 60_000 ? 1.1 : ms < 900_000 ? 1.6 : 2.25;
}

/** Every place at once. Typing also looks inside the texts. */
export function Gallery() {
  const jobs = useJobsStore((s) => s.jobs);
  const [word, setWord] = useState("");
  const [tag, setTag] = useState("");
  const tags = [...new Set(jobs.flatMap((j) => j.tags))].sort();
  // Every card says how long its recording is and takes its width from that. The cards are
  // there at once; this fills them in.
  useEffect(() => {
    for (const job of jobs) {
      if (!isFailed(job) && job.transcript_json_path) loadTranscript(job.transcript_json_path);
    }
  }, [jobs]);
  const pool = tag ? jobs.filter((j) => j.tags.includes(tag)) : jobs;

  return (
    <section id="find" aria-label="All recordings">
      <input
        id="word"
        type="search"
        // biome-ignore lint/a11y/noAutofocus: the screen exists to type in this field
        autoFocus
        placeholder="Find a name or something said"
        aria-label="Find a name or something said"
        value={word}
        onChange={(e) => setWord(e.target.value)}
      />
      {tags.length > 0 && (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot wrap this row of toggles
        <div className="picks" role="group" aria-label="Tags">
          {tags.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tag === t}
              onClick={() => setTag(tag === t ? "" : t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {word.trim() ? (
        <Said jobs={pool} word={word.trim()} />
      ) : (
        <Hung jobs={pool} all={!tag && jobs.length > 0 ? jobs.length : 0} />
      )}
    </section>
  );
}

function Hung({ jobs, all }: { jobs: JobMetadata[]; all: number }) {
  const show = useAppStore((s) => s.show);
  const places = useSettingsStore((s) => s.places);
  const texts = useTranscripts((s) => s.byPath);
  const running = useNewJobStore((s) => s.running);
  const [asking, setAsking] = useState(false);

  return (
    <div className="hung">
      {jobs.map((job) => {
        const data = texts[job.transcript_json_path ?? ""];
        const a = shape(data);
        return (
          <button
            key={job.id}
            type="button"
            className="work"
            style={{ "--a": a } as React.CSSProperties}
            onClick={() => show(job.id)}
          >
            <i>
              <PlacePicture place={placeOf(job, places)} width={Math.round(420 * a)} height={420} />
            </i>
            <b>{displayName(job)}</b>
            <span>{isFailed(job) ? "It could not be transcribed." : about(job, data)}</span>
          </button>
        );
      })}
      <i />
      {all > 0 && !running && (
        <p className="end">
          <button type="button" className="tool" onClick={() => setAsking(true)}>
            Delete all recordings
          </button>
        </p>
      )}
      {asking && (
        <Ask
          title={`Delete all ${many(all, "recording")}?`}
          yes="Delete everything"
          no="Keep them"
          danger
          onYes={removeAll}
          onClose={() => setAsking(false)}
        >
          <p>
            Every text, summary and translation is deleted for good. Your original files are not
            touched.
          </p>
        </Ask>
      )}
    </div>
  );
}

function Said({ jobs, word }: { jobs: JobMetadata[]; word: string }) {
  const show = useAppStore((s) => s.show);
  const places = useSettingsStore((s) => s.places);
  const texts = useTranscripts((s) => s.byPath);
  const [more, setMore] = useState<string[]>([]);

  const looking = jobs.some(
    (j) => !isFailed(j) && j.transcript_json_path && !(j.transcript_json_path in texts)
  );
  const needle = normalize(word);
  const found = jobs
    .map((job) => {
      const segments = texts[job.transcript_json_path ?? ""]?.segments ?? [];
      return {
        job,
        named: matchesQuery(`${displayName(job)} ${job.tags.join(" ")}`, word),
        said: segments.flatMap((s, at) =>
          normalize(s.text).includes(needle) ? [{ ...s, at }] : []
        ),
      };
    })
    .filter((x) => x.named || x.said.length)
    .sort((a, b) => b.said.length - a.said.length);
  const total = found.reduce((n, x) => n + x.said.length, 0);

  const hear = (id: string, segment: number) =>
    useAppStore.setState({ view: "text", selectedJobId: id, jump: { word, segment } });

  return (
    <div className="said">
      <p role="status">
        {looking
          ? "Looking inside the texts…"
          : found.length
            ? `${total ? `Said ${many(total, "time")}, in` : "Found"} ${many(found.length, "recording")}.`
            : `Nobody says “${word}”, and no recording is called that.`}
      </p>
      {found.map(({ job, said }) => (
        <section key={job.id}>
          <button
            type="button"
            className="work"
            aria-label={displayName(job)}
            onClick={() => show(job.id)}
          >
            <i>
              <PlacePicture place={placeOf(job, places)} width={148} height={92} />
            </i>
          </button>
          <div>
            <h2>{highlightText(displayName(job), word)}</h2>
            {said.slice(0, more.includes(job.id) ? said.length : 4).map((s) => (
              <button key={s.at} type="button" className="hit" onClick={() => hear(job.id, s.at)}>
                <time>{formatMs(s.start_ms)}</time>
                <span>{highlightText(s.text, word)}</span>
              </button>
            ))}
            {said.length > 4 && !more.includes(job.id) && (
              <button type="button" className="hit" onClick={() => setMore([...more, job.id])}>
                <time />
                <span>{said.length - 4} more</span>
              </button>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
