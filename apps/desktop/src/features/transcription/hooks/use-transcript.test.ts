import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TranscriptData } from "@/lib/types";

vi.mock("@/features/transcription/actions", () => ({
  readTranscript: vi.fn(),
}));

import { readTranscript } from "@/features/transcription/actions";
import { useTranscript } from "./use-transcript";

const mockReadTranscript = vi.mocked(readTranscript);

const transcript: TranscriptData = {
  schema_version: 1,
  job_id: "j1",
  language: "en",
  input_path: "/audio/a.mp3",
  speaker_names: { SPEAKER_0: "Alice" },
  segments: [{ start_ms: 0, end_ms: 1_000, text: "Hello", speaker: "SPEAKER_0" }],
};

beforeEach(() => {
  mockReadTranscript.mockReset();
});

describe("no path", () => {
  it("does not call readTranscript", () => {
    renderHook(() => useTranscript(undefined));
    expect(mockReadTranscript).not.toHaveBeenCalled();
  });
  it("returns null data, empty speakerNames, and loading=false", () => {
    const { result } = renderHook(() => useTranscript(undefined));
    expect(result.current.data).toBeNull();
    expect(result.current.speakerNames).toEqual({});
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
  });
});

describe("successful load", () => {
  it("sets loading=true immediately after path is provided", () => {
    let settle!: (v: TranscriptData) => void;
    const pending = new Promise<TranscriptData>((r) => {
      settle = r;
    });
    mockReadTranscript.mockReturnValue(pending);

    const { result } = renderHook(() => useTranscript("/path/a.json"));
    expect(result.current.loading).toBe(true);

    // settle the promise to avoid unhandled rejection
    act(() => settle(transcript));
  });
  it("populates data and speakerNames when the fetch resolves", async () => {
    mockReadTranscript.mockResolvedValue(transcript);
    const { result } = renderHook(() => useTranscript("/path/a.json"));
    await waitFor(() => expect(result.current.data).toEqual(transcript));
    expect(result.current.speakerNames).toEqual({ SPEAKER_0: "Alice" });
    expect(result.current.loading).toBe(false);
  });
  it("uses an empty object for speakerNames when transcript has none", async () => {
    const noNames: TranscriptData = { ...transcript, speaker_names: undefined };
    mockReadTranscript.mockResolvedValue(noNames);
    const { result } = renderHook(() => useTranscript("/path/a.json"));
    await waitFor(() => expect(result.current.data).toEqual(noNames));
    expect(result.current.speakerNames).toEqual({});
  });
});

describe("failed load", () => {
  it("sets error and clears loading on rejection", async () => {
    mockReadTranscript.mockRejectedValue("file not found");
    const { result } = renderHook(() => useTranscript("/path/missing.json"));
    await waitFor(() => expect(result.current.error).toBe("file not found"));
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
  });
  it("uses the fallback message for non-string errors", async () => {
    mockReadTranscript.mockRejectedValue(new Error("unexpected"));
    const { result } = renderHook(() => useTranscript("/path/a.json"));
    await waitFor(() => expect(result.current.error).toBe("Failed to load transcript."));
  });
  it("clears a previous error when retrying with a new path", async () => {
    mockReadTranscript.mockRejectedValueOnce("first error").mockResolvedValueOnce(transcript);

    const { result, rerender } = renderHook(({ path }: { path: string }) => useTranscript(path), {
      initialProps: { path: "/path/bad.json" },
    });
    await waitFor(() => expect(result.current.error).toBe("first error"));

    rerender({ path: "/path/good.json" });
    await waitFor(() => expect(result.current.data).toEqual(transcript));
    expect(result.current.error).toBeNull();
  });
});

describe("stale result cancellation", () => {
  it("ignores the result of a superseded fetch when path changes rapidly", async () => {
    let resolveFirst!: (v: TranscriptData) => void;
    const firstPending = new Promise<TranscriptData>((r) => {
      resolveFirst = r;
    });
    const secondTranscript: TranscriptData = { ...transcript, job_id: "j2" };

    mockReadTranscript.mockReturnValueOnce(firstPending).mockResolvedValueOnce(secondTranscript);

    const { result, rerender } = renderHook(({ path }: { path: string }) => useTranscript(path), {
      initialProps: { path: "/path/a.json" },
    });

    // Change path before the first fetch resolves → triggers cleanup (cancelled=true)
    rerender({ path: "/path/b.json" });

    // Second fetch settles; data should reflect it
    await waitFor(() => expect(result.current.data).toEqual(secondTranscript));

    // Resolving the stale first fetch should be a no-op
    await act(async () => {
      resolveFirst(transcript);
    });
    expect(result.current.data?.job_id).toBe("j2");
  });
});

describe("path becomes undefined", () => {
  it("clears data and speakerNames when path is removed", async () => {
    mockReadTranscript.mockResolvedValue(transcript);

    const { result, rerender } = renderHook(
      ({ path }: { path: string | undefined }) => useTranscript(path),
      { initialProps: { path: "/path/a.json" as string | undefined } }
    );
    await waitFor(() => expect(result.current.data).toEqual(transcript));

    rerender({ path: undefined });
    expect(result.current.data).toBeNull();
    expect(result.current.speakerNames).toEqual({});
  });
});
