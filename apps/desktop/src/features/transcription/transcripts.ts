import { create } from "zustand";
import type { TranscriptData } from "@/lib/types";
import { tauriError } from "@/lib/utils";
import { readTranscript } from "./actions";

interface Transcripts {
  /** Texts read so far, kept in memory by path. null: it could not be read. */
  byPath: Record<string, TranscriptData | null>;
  /** Why a text could not be read. */
  errors: Record<string, string>;
}

export const useTranscripts = create<Transcripts>(() => ({ byPath: {}, errors: {} }));

const asked = new Set<string>();

export function putTranscript(path: string, data: TranscriptData | null): void {
  useTranscripts.setState((s) => ({ byPath: { ...s.byPath, [path]: data } }));
}

/** Reads a text once; one that failed is tried again when asked for again. */
export function loadTranscript(path: string): void {
  if (asked.has(path) || useTranscripts.getState().byPath[path]) return;
  asked.add(path);
  readTranscript(path)
    .then((data) => putTranscript(path, data))
    .catch((e) => {
      const reason = tauriError(e, "The text could not be read.");
      useTranscripts.setState((s) => ({ errors: { ...s.errors, [path]: reason } }));
      putTranscript(path, null);
    })
    .finally(() => asked.delete(path));
}
