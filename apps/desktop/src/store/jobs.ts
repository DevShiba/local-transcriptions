import { create } from "zustand";
import type { JobMetadata } from "@/lib/types";

interface JobsState {
  jobs: JobMetadata[];
  initJobs: (jobs: JobMetadata[]) => void;
  addJob: (job: JobMetadata) => void;
  updateJobTitle: (id: string, title: string) => void;
  updateJobTags: (id: string, tags: string[]) => void;
  clearJobAudio: (id: string) => void;
  setJobTranslation: (id: string, language: string, path: string) => void;
  deleteJob: (id: string) => void;
  deleteAllJobs: () => void;
}

export const useJobsStore = create<JobsState>((set) => ({
  jobs: [],
  initJobs: (jobs) => set({ jobs }),
  addJob: (job) => set((s) => ({ jobs: [job, ...s.jobs] })),
  updateJobTitle: (id, title) =>
    set((s) => ({
      jobs: s.jobs.map((j) => (j.id === id ? { ...j, title: title.trim() || undefined } : j)),
    })),
  updateJobTags: (id, tags) =>
    set((s) => ({
      jobs: s.jobs.map((j) => (j.id === id ? { ...j, tags } : j)),
    })),
  clearJobAudio: (id) =>
    set((s) => ({
      jobs: s.jobs.map((j) => (j.id === id ? { ...j, normalized_audio_path: undefined } : j)),
    })),
  setJobTranslation: (id, language, path) =>
    set((s) => ({
      jobs: s.jobs.map((j) =>
        j.id === id ? { ...j, translations: { ...(j.translations ?? {}), [language]: path } } : j
      ),
    })),
  deleteJob: (id) => set((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) })),
  deleteAllJobs: () => set({ jobs: [] }),
}));
