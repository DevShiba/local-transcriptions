import { create } from "zustand";
import { tauriError } from "@/lib/utils";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { readTranscript, translateTranscript } from "./actions";
import { putTranscript } from "./transcripts";

export interface Translating {
  to: string;
  /** Phrases that have come back so far. */
  done: number;
  total: number;
  /** The line still being written. */
  rest: string;
}

/** Translations outlive the screens, so their progress is kept here, by recording. */
export const useTranslations = create<{
  running: Record<string, Translating>;
  failed: Record<string, string>;
}>(() => ({ running: {}, failed: {} }));

const without = <T>(all: Record<string, T>, id: string): Record<string, T> => {
  const { [id]: _, ...rest } = all;
  return rest;
};

/** A token of the model's answer, which is one numbered line for each phrase. */
export function addTranslationToken({ id, token }: { id: string; token: string }): void {
  useTranslations.setState((s) => {
    const now = s.running[id];
    if (!now) return s;
    const lines = (now.rest + token).split("\n");
    const rest = lines.pop() ?? "";
    const done = now.done + lines.filter((line) => /^\s*\d+[.)] /.test(line)).length;
    return { running: { ...s.running, [id]: { ...now, rest, done: Math.min(done, now.total) } } };
  });
}

export async function translate(id: string, to: string, model: string, total: number) {
  if (useTranslations.getState().running[id]) return;
  useTranslations.setState((s) => ({
    running: { ...s.running, [id]: { to, done: 0, total, rest: "" } },
    failed: without(s.failed, id),
  }));
  const written = useAppStore.getState().startWriting();
  try {
    const result = await translateTranscript({
      jobId: id,
      targetLanguage: to,
      model,
      ollamaBaseUrl: useSettingsStore.getState().ollamaBaseUrl,
    });
    // Read again: translating into the same language writes over the same file.
    putTranscript(result.path, await readTranscript(result.path));
    useJobsStore.getState().setJobTranslation(id, result.language, result.path);
  } catch (e) {
    const reason = tauriError(e, "Translation failed. Is Ollama running?");
    useTranslations.setState((s) => ({ failed: { ...s.failed, [id]: reason } }));
  } finally {
    useTranslations.setState((s) => ({ running: without(s.running, id) }));
    written();
  }
}
