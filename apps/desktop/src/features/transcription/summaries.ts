import { create } from "zustand";
import type { Summary } from "@/lib/types";
import { tauriError } from "@/lib/utils";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { deleteSummary, generateSummary, loadAllSummaries } from "./actions";

export interface SummaryForm {
  prompt: string;
  recordings: string[];
  language: string;
  model: string;
}

interface SummariesState {
  /** null until read. */
  list: Summary[] | null;
  /** The summary on show; the one being written has its page when this names it. */
  open: string | null;
  form: SummaryForm | null;
  /** The one being written, with the text so far. */
  writing: { id: string; recordings: string[]; prompt: string; text: string } | null;
  /** Why the last thing asked of a summary did not happen. */
  error: string | null;
  word: string;
  tags: string[];
}

/** What the summaries page holds. It outlives the page, and so does the writing. */
export const useSummaries = create<SummariesState>(() => ({
  list: null,
  open: null,
  form: null,
  writing: null,
  error: null,
  word: "",
  tags: [],
}));

const set = useSummaries.setState;

export async function loadSummaryList(): Promise<void> {
  try {
    set({ list: await loadAllSummaries() });
  } catch (e) {
    set({ list: [], error: tauriError(e, "The summaries could not be read.") });
  }
}

export function addSummaryToken({ id, token }: { id: string; token: string }): void {
  set((s) =>
    s.writing?.id === id ? { writing: { ...s.writing, text: s.writing.text + token } } : s
  );
}

/** Writes the summary asked for on the form. It goes on whatever screen is shown. */
export async function writeSummary(): Promise<void> {
  const { form, writing } = useSummaries.getState();
  if (!form || writing) return;
  const about = useJobsStore
    .getState()
    .jobs.filter((j) => form.recordings.includes(j.id) && j.transcript_json_path)
    // In the order they were chosen: the summary is kept with the first.
    .sort((a, b) => form.recordings.indexOf(a.id) - form.recordings.indexOf(b.id));
  const prompt = form.prompt.trim();
  if (!prompt || about.length === 0) return;

  const id = crypto.randomUUID();
  const recordings = about.map((j) => j.id);
  set({ writing: { id, recordings, prompt, text: "" }, form: null, open: id, error: null });
  const written = useAppStore.getState().startWriting();
  try {
    const summary = await generateSummary({
      id,
      jobIds: recordings,
      transcriptJsonPaths: about.map((j) => j.transcript_json_path as string),
      prompt,
      language: form.language,
      model: form.model,
      ollamaBaseUrl: useSettingsStore.getState().ollamaBaseUrl,
    });
    set((s) => ({
      list: [summary, ...(s.list ?? []).filter((x) => x.id !== summary.id)],
      // Whoever is reading another one stays with it.
      open: s.open === id ? summary.id : s.open,
      writing: null,
    }));
  } catch (e) {
    const reason = tauriError(e, "The summary was not written. Check that Ollama is running.");
    set((s) => ({
      writing: null,
      open: s.open === id ? null : s.open,
      // The question comes back as it was asked, unless a new one has been typed meanwhile.
      ...(s.form?.prompt.trim() ? { error: `“${prompt}”: ${reason}` } : { form, error: reason }),
    }));
  } finally {
    written();
  }
}

/** Deletes these summaries; one that could not be deleted stays in the list. */
export async function removeSummaries(gone: Summary[]): Promise<void> {
  set({ error: null });
  const deleted = new Set<string>();
  await Promise.all(
    gone.map((s) =>
      deleteSummary(s.job_ids[0], s.id)
        .then(() => deleted.add(s.id))
        .catch((e) => set({ error: tauriError(e, "It could not be deleted.") }))
    )
  );
  set((s) => ({
    list: s.list?.filter((x) => !deleted.has(x.id)) ?? null,
    open: s.open && deleted.has(s.open) ? null : s.open,
  }));
}
