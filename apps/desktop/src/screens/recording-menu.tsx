import { useCallback, useEffect, useRef, useState } from "react";
import { loadSummaries } from "@/features/transcription/actions";
import {
  again,
  removeRecording,
  removeSound,
  rename,
  setTags,
} from "@/features/transcription/recordings";
import { useNewJobStore } from "@/features/transcription/store";
import { useTranscripts } from "@/features/transcription/transcripts";
import { displayName, type JobMetadata } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { Ask } from "./ask";
import { MoreIcon } from "./icons";
import { Menu, type MenuItem } from "./menu";
import { isFailed } from "./place";
import { SaveDialog } from "./save-dialog";
import { many } from "./words";

type Question = "save" | "rename" | "tags" | "unsound" | "delete";

interface RecordingMenuProps {
  job: JobMetadata;
  /** How the dots button looks where it stands. */
  trigger?: string;
  /** The translation on screen, if any: what Save as a file offers first. */
  language?: string;
}

/** The dots button of a recording, with everything behind it. */
export function RecordingMenu({ job, trigger = "pill line dots", language }: RecordingMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [asking, setAsking] = useState<Question | null>(null);
  const running = useNewJobStore((s) => s.running);
  const data = useTranscripts((s) => s.byPath[job.transcript_json_path ?? ""]);
  const closeMenu = useCallback(() => setAnchor(null), []);
  const done = () => setAsking(null);

  const items: (MenuItem | false)[] = [
    !!data && { label: "Save as a file", run: () => setAsking("save") },
    !!data && {
      label: "Summarize",
      run: () => useAppStore.setState({ summarize: job.id, view: "summaries" }),
    },
    { label: "Rename", run: () => setAsking("rename") },
    { label: "Tags", run: () => setAsking("tags") },
    "-",
    !running && {
      label: isFailed(job) ? "Try again" : "Transcribe again",
      run: () => again(job),
    },
    !!job.normalized_audio_path && { label: "Remove the sound", run: () => setAsking("unsound") },
    { label: "Delete", run: () => setAsking("delete") },
  ];

  return (
    <>
      <button
        type="button"
        className={trigger}
        aria-label="More for this recording"
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        <MoreIcon />
      </button>
      {anchor && <Menu anchor={anchor} items={items.filter((i) => !!i)} onClose={closeMenu} />}
      {asking === "rename" && <Rename job={job} onClose={done} />}
      {asking === "tags" && <Tags job={job} onClose={done} />}
      {asking === "delete" && <Delete job={job} onClose={done} />}
      {asking === "unsound" && (
        <Ask
          title="Remove the sound?"
          yes="Remove the sound"
          no="Keep it"
          danger
          onYes={() => removeSound(job.id)}
          onClose={done}
        >
          <p>
            The copy this app keeps for playing goes away and frees space. The text stays, and so
            does your original file.
          </p>
        </Ask>
      )}
      {asking === "save" && data && (
        <SaveDialog job={job} data={data} language={language} onClose={done} />
      )}
    </>
  );
}

interface Asked {
  job: JobMetadata;
  onClose: () => void;
}

function Rename({ job, onClose }: Asked) {
  const [name, setName] = useState(displayName(job));
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // After the dialog has opened and placed the focus itself.
    const timer = setTimeout(() => field.current?.select());
    return () => clearTimeout(timer);
  }, []);
  return (
    <Ask title="Rename" yes="Rename" onYes={() => rename(job.id, name.trim())} onClose={onClose}>
      <input
        ref={field}
        className="field"
        aria-label="Name"
        maxLength={120}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
    </Ask>
  );
}

function Tags({ job, onClose }: Asked) {
  const jobs = useJobsStore((s) => s.jobs);
  const known = [...new Set(jobs.flatMap((j) => j.tags))].sort();
  const [on, setOn] = useState(job.tags);
  const [added, setAdded] = useState("");
  const save = () => {
    const tag = added.trim();
    setTags(job.id, tag && !on.includes(tag) ? [...on, tag] : on);
  };
  return (
    <Ask title="Tags" yes="Save" onYes={save} onClose={onClose}>
      <div className="picks">
        {known.map((tag) => (
          <label key={tag}>
            <input
              type="checkbox"
              checked={on.includes(tag)}
              onChange={() => setOn(on.includes(tag) ? on.filter((t) => t !== tag) : [...on, tag])}
            />
            <span>{tag}</span>
          </label>
        ))}
      </div>
      <input
        className="field"
        placeholder="Add a new tag"
        aria-label="New tag"
        maxLength={40}
        value={added}
        onChange={(e) => setAdded(e.target.value)}
      />
    </Ask>
  );
}

function Delete({ job, onClose }: Asked) {
  const [summaries, setSummaries] = useState(0);
  useEffect(() => {
    loadSummaries(job.id)
      .then((all) => setSummaries(all.length))
      .catch(console.error);
  }, [job.id]);
  const translations = Object.keys(job.translations ?? {}).length;
  const extra = [
    summaries && many(summaries, "summary"),
    translations && many(translations, "translation"),
  ]
    .filter(Boolean)
    .join(" and ");
  return (
    <Ask
      title={`Delete “${displayName(job)}”?`}
      yes="Delete"
      no="Keep it"
      danger
      onYes={() => removeRecording(job.id)}
      onClose={onClose}
    >
      <p>
        The text{extra && `, with its ${extra},`} is deleted for good. Your original file is not
        touched.
      </p>
    </Ask>
  );
}
