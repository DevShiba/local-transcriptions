import { useMemo, useState } from "react";
import type { JobMetadata } from "@/lib/types";
import { useJobsStore } from "@/store/jobs";
import { updateJobTags } from "../actions";

interface UseTagsResult {
  isAdding: boolean;
  setIsAdding: (v: boolean) => void;
  input: string;
  setInput: (v: string) => void;
  suggestions: string[];
  add: () => void;
  remove: (tag: string) => void;
  apply: (value: string) => void;
}

export function useTags(job: JobMetadata): UseTagsResult {
  const [isAdding, setIsAdding] = useState(false);
  const [input, setInput] = useState("");

  const allJobs = useJobsStore((s) => s.jobs);
  const updateJobTagsInStore = useJobsStore((s) => s.updateJobTags);

  const existingTags = useMemo(
    () => [...new Set(allJobs.flatMap((j) => j.tags))].sort(),
    [allJobs]
  );

  const suggestions = useMemo(() => {
    const unused = existingTags.filter((t) => !job.tags.includes(t));
    if (!input.trim()) return unused;
    const q = input.trim().toLowerCase();
    return unused.filter((t) => t.toLowerCase().includes(q));
  }, [existingTags, input, job.tags]);

  function apply(value: string) {
    const trimmed = value.trim();
    setInput("");
    setIsAdding(false);
    if (!trimmed || job.tags.includes(trimmed)) return;
    const next = [...job.tags, trimmed];
    updateJobTagsInStore(job.id, next);
    updateJobTags(job.id, next).catch(console.error);
  }

  function add() {
    apply(input);
  }

  function remove(tag: string) {
    const next = job.tags.filter((t) => t !== tag);
    updateJobTagsInStore(job.id, next);
    updateJobTags(job.id, next).catch(console.error);
  }

  return { isAdding, setIsAdding, input, setInput, suggestions, add, remove, apply };
}
