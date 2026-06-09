import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TranscriptData } from "@/lib/types";

vi.mock("@/features/transcription/actions", () => ({
  saveTranscript: vi.fn(),
}));

import { saveTranscript } from "@/features/transcription/actions";
import { useTranscriptEdit } from "./use-transcript-edit";

const mockSaveTranscript = vi.mocked(saveTranscript);

const transcript: TranscriptData = {
  schema_version: 1,
  job_id: "j1",
  language: "en",
  input_path: "/audio/test.mp3",
  segments: [
    { start_ms: 0, end_ms: 1_000, text: "Hello", speaker: "SPEAKER_0" },
    { start_ms: 1_000, end_ms: 2_000, text: "World", speaker: "SPEAKER_1" },
  ],
};

function makeParams(overrides: Record<string, unknown> = {}) {
  return {
    transcriptPath: "/transcripts/j1.json",
    data: transcript,
    setData: vi.fn(),
    speakerNames: { SPEAKER_0: "Alice" },
    setSpeakerNames: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  mockSaveTranscript.mockReset();
});

describe("initial state", () => {
  it("starts idle with no edit data", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    expect(result.current.isEditing).toBe(false);
    expect(result.current.editData).toBeNull();
    expect(result.current.isSaving).toBe(false);
    expect(result.current.saveError).toBeNull();
  });
});

describe("enter", () => {
  it("transitions to editing and provides a copy of the data", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    expect(result.current.isEditing).toBe(true);
    expect(result.current.editData).toEqual(transcript);
  });
  it("deep-clones data — editData is a different reference than the original", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    expect(result.current.editData).not.toBe(transcript);
    expect(result.current.editData?.segments).not.toBe(transcript.segments);
  });
  it("is a no-op when data prop is null", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams({ data: null })));
    act(() => result.current.enter());
    expect(result.current.isEditing).toBe(false);
  });
  it("re-entering from editing discards pending changes", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Modified"));
    act(() => result.current.enter()); // re-enter with original data
    expect(result.current.editData?.segments[0].text).toBe("Hello");
  });
});

describe("cancel", () => {
  it("returns to idle phase", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    act(() => result.current.cancel());
    expect(result.current.isEditing).toBe(false);
    expect(result.current.editData).toBeNull();
  });
});

describe("segment mutations", () => {
  it("changeSegmentText updates text at the given index", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Updated"));
    expect(result.current.editData?.segments[0].text).toBe("Updated");
  });
  it("changeSegmentText does not mutate other segments", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Changed"));
    expect(result.current.editData?.segments[1].text).toBe("World");
  });
  it("changeSegmentSpeaker updates the speaker at the given index", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    act(() => result.current.changeSegmentSpeaker(0, null));
    expect(result.current.editData?.segments[0].speaker).toBeNull();
  });
  it("segment mutations produce a new array reference (immutable update)", () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    const before = result.current.editData?.segments;
    act(() => result.current.changeSegmentText(0, "Changed"));
    expect(result.current.editData?.segments).not.toBe(before);
  });
});

describe("save — success", () => {
  it("calls saveTranscript with the correct path and data", async () => {
    mockSaveTranscript.mockResolvedValue(undefined);
    const params = makeParams();
    const { result } = renderHook(() => useTranscriptEdit(params));
    act(() => result.current.enter());
    await act(async () => {
      await result.current.save();
    });
    expect(mockSaveTranscript).toHaveBeenCalledWith(
      "/transcripts/j1.json",
      expect.objectContaining({ job_id: "j1" })
    );
  });
  it("calls setData with the saved transcript", async () => {
    mockSaveTranscript.mockResolvedValue(undefined);
    const params = makeParams();
    const { result } = renderHook(() => useTranscriptEdit(params));
    act(() => result.current.enter());
    await act(async () => {
      await result.current.save();
    });
    expect(params.setData).toHaveBeenCalledOnce();
  });
  it("returns to idle after a successful save", async () => {
    mockSaveTranscript.mockResolvedValue(undefined);
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.isEditing).toBe(false);
    expect(result.current.isSaving).toBe(false);
  });
  it("bakes speaker_names from prop into the saved data", async () => {
    mockSaveTranscript.mockResolvedValue(undefined);
    const params = makeParams({ speakerNames: { SPEAKER_0: "Alice" } });
    const { result } = renderHook(() => useTranscriptEdit(params));
    act(() => result.current.enter());
    await act(async () => {
      await result.current.save();
    });
    const saved = mockSaveTranscript.mock.calls[0][1];
    expect(saved.speaker_names).toEqual({ SPEAKER_0: "Alice" });
  });
});

describe("save — failure", () => {
  it("sets saveError and stays in editing phase", async () => {
    mockSaveTranscript.mockRejectedValue("disk full");
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.isSaving).toBe(false);
    expect(result.current.isEditing).toBe(true);
    expect(result.current.saveError).toBe("disk full");
  });
  it("preserves editData after a failed save", async () => {
    mockSaveTranscript.mockRejectedValue("disk full");
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Changed"));
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.editData?.segments[0].text).toBe("Changed");
  });
  it("uses fallback message for non-string errors", async () => {
    mockSaveTranscript.mockRejectedValue(new Error("system error"));
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    act(() => result.current.enter());
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.saveError).toBe("Failed to save. Try again.");
  });
});

describe("save — guard", () => {
  it("is a no-op when not in editing phase", async () => {
    const { result } = renderHook(() => useTranscriptEdit(makeParams()));
    await act(async () => {
      await result.current.save();
    });
    expect(mockSaveTranscript).not.toHaveBeenCalled();
  });
});
