import type { JobMetadata } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { deleteAllJobs, deleteJob, deleteJobAudio, updateJobTags, updateJobTitle } from "./actions";
import { player } from "./hooks/use-audio-player";
import { useNewJobStore } from "./store";

// What can be done to a recording. The screen changes at once; the disk follows.

export function rename(id: string, title: string): void {
  useJobsStore.getState().updateJobTitle(id, title);
  updateJobTitle(id, title.trim() || null).catch(console.error);
}

export function setTags(id: string, tags: string[]): void {
  useJobsStore.getState().updateJobTags(id, tags);
  updateJobTags(id, tags).catch(console.error);
}

export async function removeSound(id: string): Promise<void> {
  player.load(null);
  useJobsStore.getState().clearJobAudio(id);
  await deleteJobAudio(id).catch(console.error);
}

export async function removeRecording(id: string): Promise<void> {
  const { jobs, deleteJob: drop } = useJobsStore.getState();
  const at = jobs.findIndex((j) => j.id === id);
  const rest = jobs.filter((j) => j.id !== id);
  player.load(null);
  drop(id);
  useAppStore.getState().show(rest[Math.min(at, rest.length - 1)]?.id ?? null);
  try {
    await deleteJob(id);
    useSettingsStore.getState().forgetPlace(id);
  } catch (e) {
    console.error(e);
  }
}

export async function removeAll(): Promise<void> {
  player.load(null);
  useJobsStore.getState().deleteAllJobs();
  useAppStore.getState().show(null);
  try {
    await deleteAllJobs();
    useSettingsStore.getState().forgetAllPlaces();
  } catch (e) {
    console.error(e);
  }
}

/** Opens the form filled in from a recording, to make it again. One at a time. */
export function again(job: JobMetadata): void {
  if (useNewJobStore.getState().isRunning) return;
  useNewJobStore.getState().prefillFromJob(job);
  useAppStore.getState().go("new");
}
