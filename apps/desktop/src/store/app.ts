import { create } from "zustand";

export type View = "new-job" | "job-detail" | "settings" | "summaries";

interface AppState {
  view: View;
  selectedJobId: string | null;
  setView: (view: View) => void;
  selectJob: (id: string) => void;
  newJob: () => void;
  openSettings: () => void;
  openSummaries: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  view: "new-job",
  selectedJobId: null,
  setView: (view) => set({ view }),
  selectJob: (id) => set({ view: "job-detail", selectedJobId: id }),
  newJob: () => set({ view: "new-job", selectedJobId: null }),
  openSettings: () => set({ view: "settings" }),
  openSummaries: () => set({ view: "summaries", selectedJobId: null }),
}));
