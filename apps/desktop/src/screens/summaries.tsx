import { useEffect, useState } from "react";
import { exportSummary, listOllamaModels } from "@/features/transcription/actions";
import {
  loadSummaryList,
  removeSummaries,
  type SummaryForm,
  useSummaries,
  writeSummary,
} from "@/features/transcription/summaries";
import { DEFAULT_OLLAMA_MODEL, SUMMARY_LANGUAGES } from "@/lib/constants";
import { displayName, type JobMetadata, type Summary } from "@/lib/types";
import { matchesQuery, tauriError } from "@/lib/utils";
import { PlacePicture } from "@/scenery/Landscape";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { Ask } from "./ask";
import { OllamaPlace } from "./ollama-place";
import { isFailed, placeOf } from "./place";
import { Rich } from "./rich";
import { CloseButton, CopyButton } from "./sheet";
import { many, since } from "./words";

const set = useSummaries.setState;

function newSummary(recordings: string[]) {
  const model = useSettingsStore.getState().defaultOllamaModel ?? DEFAULT_OLLAMA_MODEL;
  set({
    form: { prompt: "", recordings, language: "English", model },
    open: null,
    error: null,
  });
}

/** The names of the recordings a summary is about. */
function names(jobs: JobMetadata[], ids: string[]) {
  return ids
    .flatMap((id) => {
      const job = jobs.find((j) => j.id === id);
      return job ? [displayName(job)] : [];
    })
    .join(" and ");
}

/** The places of the recordings a summary is about. */
function Pictures({ ids }: { ids: string[] }) {
  const jobs = useJobsStore((s) => s.jobs);
  const places = useSettingsStore((s) => s.places);
  return (
    <span className="pics">
      {ids.map((id) => {
        const job = jobs.find((j) => j.id === id);
        return (
          job && <PlacePicture key={id} place={placeOf(job, places)} width={168} height={108} />
        );
      })}
    </span>
  );
}

/** Summaries: written by a model about one recording or several. */
export function Summaries() {
  const form = useSummaries((s) => s.form);
  const onWriting = useSummaries((s) => !!s.writing && s.open === s.writing.id);
  const summarize = useAppStore((s) => s.summarize);

  useEffect(() => {
    loadSummaryList();
  }, []);

  // Asked for from a recording's menu.
  useEffect(() => {
    if (!summarize) return;
    // A question already typed stays: the recording joins the ones it is about.
    const typed = useSummaries.getState().form;
    if (typed?.prompt.trim()) {
      const recordings = [...new Set([...typed.recordings, summarize])];
      set({ form: { ...typed, recordings }, open: null });
    } else {
      newSummary([summarize]);
    }
    useAppStore.setState({ summarize: null });
  }, [summarize]);

  // Before the app's own Escape: it closes the form or the open summary first.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("dialog[open], #menu")) return;
      const at = e.target as HTMLInputElement;
      // A search box empties itself first.
      if (at.matches?.("input[type=search]") && at.value) return;
      const now = useSummaries.getState();
      if (now.form) {
        e.preventDefault();
        // A half-written question stays, wherever the focus is: Cancel is the way out.
        if (!now.form.prompt.trim()) set({ form: null, error: null });
      } else if (now.open && now.open !== now.writing?.id) {
        e.preventDefault();
        set({ open: null });
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  if (form) return <Form form={form} />;
  if (onWriting) return <Writing />;
  return <List />;
}

function Writing() {
  const writing = useSummaries((s) => s.writing);
  const jobs = useJobsStore((s) => s.jobs);
  if (!writing) return null;
  return (
    <>
      <header id="bar" data-tauri-drag-region>
        <strong>Writing</strong>
      </header>
      <div id="sheet" tabIndex={-1}>
        <h1>{writing.prompt}</h1>
        <p className="meta">About {names(jobs, writing.recordings)}.</p>
        <div id="stream" className="rich" aria-live="off">
          <Rich text={writing.text} />
        </div>
      </div>
      <footer id="foot">
        <div className="do">
          <button type="button" className="pill line" onClick={() => set({ open: null })}>
            All summaries
          </button>
        </div>
      </footer>
    </>
  );
}

function Form({ form }: { form: SummaryForm }) {
  const jobs = useJobsStore((s) => s.jobs);
  const places = useSettingsStore((s) => s.places);
  const url = useSettingsStore((s) => s.ollamaBaseUrl);
  const error = useSummaries((s) => s.error);
  const busy = useSummaries((s) => !!s.writing);
  const [models, setModels] = useState<string[]>([]);
  const [word, setWord] = useState("");

  const have = jobs.filter((j) => !isFailed(j) && j.transcript_json_path);
  const chosen = (id: string) => form.recordings.includes(id);
  // A chosen one stays in sight whatever is typed.
  const offered = have.filter((j) => chosen(j.id) || matchesQuery(displayName(j), word));
  const change = (changed: Partial<SummaryForm>) =>
    set((s) => ({ form: s.form && { ...s.form, ...changed } }));
  // One deleted since it was chosen no longer counts.
  const any = have.some((j) => chosen(j.id));
  const ready = !!form.prompt.trim() && any && !busy;

  useEffect(() => {
    listOllamaModels(url)
      .then(setModels)
      .catch(() => {});
  }, [url]);

  // The model on the form is one that is there.
  useEffect(() => {
    if (models.length && !models.includes(form.model)) {
      set((s) => ({ form: s.form && { ...s.form, model: models[0] } }));
    }
  }, [models, form.model]);

  return (
    <>
      <header id="bar" data-tauri-drag-region>
        <strong>New summary</strong>
      </header>
      <div id="sheet" tabIndex={-1}>
        {error && (
          <p className="note" role="alert">
            {error}
          </p>
        )}
        <textarea
          id="ask"
          rows={3}
          // biome-ignore lint/a11y/noAutofocus: the form starts with the question
          autoFocus
          placeholder="What do you want to know?"
          aria-label="What do you want to know?"
          value={form.prompt}
          onChange={(e) => change({ prompt: e.target.value })}
        />
        <h2>About which recordings?</h2>
        {have.length > 5 && (
          <p>
            <input
              className="field"
              type="search"
              placeholder="Find a recording"
              aria-label="Find a recording"
              value={word}
              onChange={(e) => setWord(e.target.value)}
            />
          </p>
        )}
        <div className="choose">
          {offered.map((job) => (
            <label key={job.id}>
              <input
                type="checkbox"
                checked={chosen(job.id)}
                onChange={() =>
                  change({
                    recordings: chosen(job.id)
                      ? form.recordings.filter((id) => id !== job.id)
                      : [...form.recordings, job.id],
                  })
                }
              />
              <PlacePicture place={placeOf(job, places)} />
              <span>{displayName(job)}</span>
            </label>
          ))}
        </div>
        <div className="rows">
          <label>
            <span>Answer in</span>
            <select value={form.language} onChange={(e) => change({ language: e.target.value })}>
              {SUMMARY_LANGUAGES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label htmlFor="sum-model">
            <span>Model</span>
            {models.length > 0 ? (
              <select
                id="sum-model"
                value={form.model}
                onChange={(e) => change({ model: e.target.value })}
              >
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            ) : (
              <input
                id="sum-model"
                className="field"
                value={form.model}
                placeholder="qwen2.5:7b"
                spellCheck={false}
                onChange={(e) => change({ model: e.target.value })}
              />
            )}
          </label>
        </div>
      </div>
      <footer id="foot">
        <div className="do">
          <button type="button" className="pill" disabled={!ready} onClick={writeSummary}>
            Write it
          </button>
          <button
            type="button"
            className="pill line"
            onClick={() => set({ form: null, error: null })}
          >
            Cancel
          </button>
        </div>
        <p className="hint" id="need">
          {!any
            ? "Choose at least one recording."
            : busy && "Another summary is being written. This one can be written after it."}
        </p>
      </footer>
    </>
  );
}

function List() {
  const list = useSummaries((s) => s.list);
  const open = useSummaries((s) => s.open);
  const word = useSummaries((s) => s.word);
  const picked = useSummaries((s) => s.tags);
  const error = useSummaries((s) => s.error);
  const writing = useSummaries((s) => s.writing);
  const jobs = useJobsStore((s) => s.jobs);
  const [deleting, setDeleting] = useState<Summary[] | null>(null);
  const [all, setAll] = useState(false);

  const have = jobs.filter((j) => !isFailed(j) && j.transcript_json_path);
  const tagsOf = (s: Summary) =>
    s.job_ids.flatMap((id) => jobs.find((j) => j.id === id)?.tags ?? []);
  const tags = [...new Set((list ?? []).flatMap(tagsOf))].sort();
  const on = picked.filter((t) => tags.includes(t));
  const got = (list ?? []).filter(
    (s) =>
      matchesQuery(
        `${s.prompt} ${s.content} ${s.model} ${s.language} ${names(jobs, s.job_ids)}`,
        word
      ) &&
      (!on.length || tagsOf(s).some((t) => on.includes(t)))
  );
  const none = list?.length
    ? "Nothing matches."
    : have.length
      ? "No summaries yet. Ask a question about one recording or several."
      : "Summaries need a recording first.";
  const ask = (gone: Summary[], every: boolean) => {
    setAll(every);
    setDeleting(gone);
  };

  return (
    <>
      <header id="bar" data-tauri-drag-region>
        {!!list?.length && (
          <input
            id="sumword"
            className="field"
            type="search"
            placeholder="Find in summaries"
            aria-label="Find in summaries"
            value={word}
            onChange={(e) => set({ word: e.target.value })}
          />
        )}
      </header>
      <div id="sheet" tabIndex={-1}>
        <h1>Summaries</h1>
        {tags.length > 0 && (
          // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot wrap this row of toggles
          <div className="picks" role="group" aria-label="Tags">
            {tags.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={on.includes(t)}
                onClick={() =>
                  set({ tags: on.includes(t) ? on.filter((x) => x !== t) : [...on, t] })
                }
              >
                {t}
              </button>
            ))}
          </div>
        )}
        {error && (
          <p className="note" role="alert">
            {error}
          </p>
        )}
        <div className="sumlist">
          {writing && (
            <article>
              <button type="button" className="sum" onClick={() => set({ open: writing.id })}>
                <Pictures ids={writing.recordings} />
                <span>
                  <b>{writing.prompt}</b>
                  <small>About {names(jobs, writing.recordings)}. Being written now.</small>
                </span>
              </button>
            </article>
          )}
          {got.map((s) => {
            const shown = s.id === open;
            return (
              <article key={s.id} className={shown ? "open" : undefined}>
                <button
                  type="button"
                  className="sum"
                  aria-expanded={shown}
                  onClick={() => set({ open: shown ? null : s.id })}
                >
                  <Pictures ids={s.job_ids} />
                  <span>
                    <b>{s.prompt}</b>
                    <small>
                      About {names(jobs, s.job_ids)}. {since(s.created_at)}.
                    </small>
                  </span>
                </button>
                {shown && (
                  <>
                    <div className="rich">
                      <Rich text={s.content} />
                    </div>
                    <p className="hint">
                      Written in {s.language} by {s.model} <OllamaPlace />. It can contain mistakes.
                    </p>
                    <div className="tools">
                      <CopyButton text={() => s.content} />
                      <button
                        type="button"
                        className="tool"
                        onClick={() =>
                          exportSummary(s.job_ids[0], s.id).catch((e) =>
                            set({ error: tauriError(e, "It could not be saved.") })
                          )
                        }
                      >
                        Save as a file
                      </button>
                      <button type="button" className="tool" onClick={() => ask([s], false)}>
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
          {got.length === 0 && !writing && (
            <p className="meta" role="status">
              {list ? none : "Reading the summaries…"}
            </p>
          )}
        </div>
        {got.length > 1 && !word && !on.length && (
          <p className="end">
            <button type="button" className="tool" onClick={() => ask(got, true)}>
              Delete all {many(got.length, "summary")}
            </button>
          </p>
        )}
      </div>
      <footer id="foot">
        <div className="do">
          {have.length > 0 && (
            <button
              type="button"
              className="pill"
              onClick={() => {
                const { selectedJobId } = useAppStore.getState();
                const current = jobs.find((j) => j.id === selectedJobId) ?? jobs[0];
                newSummary(have.includes(current) ? [current.id] : []);
              }}
            >
              New summary
            </button>
          )}
          <CloseButton />
        </div>
      </footer>
      {deleting && (
        <Ask
          title={all ? `Delete all ${many(deleting.length, "summary")}?` : "Delete this summary?"}
          yes={all ? "Delete all" : "Delete"}
          no={all ? "Keep them" : "Keep it"}
          danger
          onYes={() => {
            removeSummaries(deleting);
          }}
          onClose={() => setDeleting(null)}
        >
          <p>
            {all
              ? "They are deleted for good. The recordings stay."
              : `“${deleting[0].prompt}” is deleted for good. The recording stays.`}
          </p>
        </Ask>
      )}
    </>
  );
}
