import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";

/** The recording on screen: the chosen one, else the newest. */
export function useShownJob() {
  const id = useAppStore((s) => s.selectedJobId);
  return useJobsStore((s) => s.jobs.find((j) => j.id === id) ?? s.jobs[0]);
}
