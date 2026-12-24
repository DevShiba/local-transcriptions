import { create } from "zustand";
import { useJobsStore } from "./jobs";

export type View = "main" | "text" | "find" | "new" | "job" | "summaries" | "settings";

/** A phrase chosen in find, to be shown when its text opens. */
export interface Jump {
  word: string;
  segment: number;
}

interface AppState {
  view: View;
  /** null means the newest recording. */
  selectedJobId: string | null;
  /** The text on the page is being corrected. */
  editing: boolean;
  /** The correction has changes that are not on disk. */
  unsaved: boolean;
  /** A move waiting for the person to agree to lose those changes. */
  leaving: (() => void) | null;
  /** How many summaries and translations are being written. */
  writing: number;
  /** A recording whose menu asked for a summary. */
  summarize: string | null;
  jump: Jump | null;
  go: (view: View) => void;
  show: (jobId: string | null, view?: View) => void;
  /** Runs a move that takes the text off the page; with unsaved changes, asks first. */
  leave: (move: () => void) => void;
  /** Counts one piece of writing as running until the returned function is called. */
  startWriting: () => () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  view: "main",
  selectedJobId: null,
  editing: false,
  unsaved: false,
  leaving: null,
  writing: 0,
  summarize: null,
  jump: null,
  go: (view) => {
    if (view !== get().view) get().leave(() => set({ view }));
  },
  show: (selectedJobId, view = "main") => {
    const now = get();
    const newest = useJobsStore.getState().jobs[0]?.id;
    const move = () => set({ view, selectedJobId });
    // Naming the recording already on screen takes nothing away.
    if (view === now.view && (selectedJobId ?? newest) === (now.selectedJobId ?? newest)) move();
    else now.leave(move);
  },
  leave: (move) => {
    if (get().unsaved) set({ leaving: move });
    else move();
  },
  startWriting: () => {
    set((s) => ({ writing: s.writing + 1 }));
    return () => set((s) => ({ writing: s.writing - 1 }));
  },
}));
