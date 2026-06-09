import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JobMetadata } from "@/lib/types";
import { useJobsStore } from "@/store/jobs";

vi.mock("@/features/transcription/actions", () => ({
  updateJobTags: vi.fn().mockResolvedValue(undefined),
}));

import { updateJobTags } from "@/features/transcription/actions";
import { useTags } from "./use-tags";

const mockUpdateJobTags = vi.mocked(updateJobTags);

function makeJob(overrides: Partial<JobMetadata> = {}): JobMetadata {
  return {
    id: "job-1",
    status: "completed",
    language: "en",
    input_path: "/audio/a.mp3",
    whisper_cli_path: "/bin/whisper",
    model_path: "/models/base",
    ffmpeg_path: "/bin/ffmpeg",
    created_at: "2024-01-01T00:00:00Z",
    tags: ["work", "meeting"],
    ...overrides,
  };
}

const primaryJob = makeJob();
const otherJob = makeJob({ id: "job-2", tags: ["personal", "meeting"] });

beforeEach(() => {
  useJobsStore.setState({ jobs: [primaryJob, otherJob] });
  mockUpdateJobTags.mockReset();
  mockUpdateJobTags.mockResolvedValue(undefined);
});

describe("suggestions", () => {
  it("returns tags from all jobs that are not already on the current job", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    // all tags: meeting, personal, work (sorted) → primaryJob already has work+meeting → unused: personal
    expect(result.current.suggestions).toEqual(["personal"]);
  });
  it("returns all unused tags when input is empty", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    expect(result.current.input).toBe("");
    expect(result.current.suggestions).toEqual(["personal"]);
  });
  it("filters suggestions by input query (case-insensitive substring)", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.setInput("PERS"));
    expect(result.current.suggestions).toEqual(["personal"]);
  });
  it("returns no suggestions when input matches no unused tag", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.setInput("xyz"));
    expect(result.current.suggestions).toEqual([]);
  });
});

describe("apply", () => {
  it("adds the new tag to the Zustand store", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.apply("design"));
    const updated = useJobsStore.getState().jobs.find((j) => j.id === "job-1");
    expect(updated?.tags).toContain("design");
  });
  it("calls the IPC action with the full updated tags list", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.apply("design"));
    expect(mockUpdateJobTags).toHaveBeenCalledWith(
      "job-1",
      expect.arrayContaining(["work", "meeting", "design"])
    );
  });
  it("clears input and closes the adding UI after apply", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.setIsAdding(true));
    act(() => result.current.setInput("design"));
    act(() => result.current.apply("design"));
    expect(result.current.input).toBe("");
    expect(result.current.isAdding).toBe(false);
  });
  it("trims surrounding whitespace from the tag value", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.apply("  design  "));
    expect(mockUpdateJobTags).toHaveBeenCalledWith("job-1", expect.arrayContaining(["design"]));
  });
  it("is a no-op for an empty string after trimming", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.apply("   "));
    expect(mockUpdateJobTags).not.toHaveBeenCalled();
  });
  it("is a no-op when the tag is already on the job", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.apply("work")); // already in primaryJob.tags
    expect(mockUpdateJobTags).not.toHaveBeenCalled();
  });
});

describe("add", () => {
  it("delegates to apply using the current input value", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.setInput("new-tag"));
    act(() => result.current.add());
    expect(mockUpdateJobTags).toHaveBeenCalledWith("job-1", expect.arrayContaining(["new-tag"]));
  });
});

describe("remove", () => {
  it("removes the specified tag from the Zustand store", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.remove("work"));
    const updated = useJobsStore.getState().jobs.find((j) => j.id === "job-1");
    expect(updated?.tags).not.toContain("work");
    expect(updated?.tags).toContain("meeting");
  });
  it("calls the IPC action without the removed tag", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.remove("work"));
    expect(mockUpdateJobTags).toHaveBeenCalledWith("job-1", ["meeting"]);
  });
  it("does not affect other jobs", () => {
    const { result } = renderHook(() => useTags(primaryJob));
    act(() => result.current.remove("meeting"));
    const other = useJobsStore.getState().jobs.find((j) => j.id === "job-2");
    expect(other?.tags).toContain("meeting");
  });
});
