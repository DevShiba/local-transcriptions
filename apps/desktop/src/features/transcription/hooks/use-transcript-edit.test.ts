import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TranscriptData } from "@/lib/types";

vi.mock("@/features/transcription/actions", () => ({
  saveTranscript: vi.fn(),
}));

import { saveTranscript } from "@/features/transcription/actions";
import { useTranscripts } from "../transcripts";
import { useTranscriptEdit } from "./use-transcript-edit";

const mockSaveTranscript = vi.mocked(saveTranscript);
const PATH = "/transcripts/j1.json";

const transcript: TranscriptData = {
  schema_version: 1,
  job_id: "j1",
  language: "en",
  input_path: "/audio/test.mp3",
  speaker_names: { SPEAKER_0: "Alice" },
  segments: [
    { start_ms: 0, end_ms: 1_000, text: " Hello", speaker: "SPEAKER_0" },
    { start_ms: 1_000, end_ms: 2_000, text: " World", speaker: "SPEAKER_1" },
  ],
};

const editor = (data: TranscriptData | null = transcript) =>
  renderHook(() => useTranscriptEdit(PATH, data)).result;

type Editor = ReturnType<typeof editor>;
const texts = (result: Editor) => result.current.edit?.segments.map((s) => s.text);
const save = (result: Editor) => act(() => result.current.save());
const saved = () => mockSaveTranscript.mock.calls[0][1];

beforeEach(() => {
  mockSaveTranscript.mockReset().mockResolvedValue(undefined);
  useTranscripts.setState({ byPath: {}, errors: {} });
});

describe("correcting", () => {
  it("starts idle", () => {
    const result = editor();
    expect(result.current).toMatchObject({
      isEditing: false,
      changed: false,
      isSaving: false,
      saveError: null,
    });
  });

  it("leaves the text it started from as it was", () => {
    const result = editor();
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Modified"));
    expect(texts(result)).toEqual(["Modified", " World"]);
    expect(transcript.segments[0].text).toBe(" Hello");
  });

  it("does not start without a text", () => {
    const result = editor(null);
    act(() => result.current.enter());
    expect(result.current.isEditing).toBe(false);
  });

  it("forgets the changes on cancel", () => {
    const result = editor();
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Modified"));
    act(() => result.current.cancel());
    expect(result.current).toMatchObject({ isEditing: false, changed: false });
    act(() => result.current.enter());
    expect(texts(result)).toEqual([" Hello", " World"]);
  });
});

describe("what counts as a change", () => {
  it.each([
    ["new words", (r: Editor) => r.current.changeSegmentText(0, "Hi"), true],
    ["another voice", (r: Editor) => r.current.changeSegmentSpeaker(1, "SPEAKER_0"), true],
    ["a new name", (r: Editor) => r.current.renameVoice("SPEAKER_1", "Bob"), true],
    [
      "the same words without the space",
      (r: Editor) => r.current.changeSegmentText(0, "Hello"),
      false,
    ],
    ["an emptied phrase", (r: Editor) => r.current.changeSegmentText(0, "  "), false],
    ["the name it has", (r: Editor) => r.current.renameVoice("SPEAKER_0", "Alice"), false],
    ["the name it goes by", (r: Editor) => r.current.renameVoice("SPEAKER_1", "Voice 2"), false],
  ])("%s", (_, change, changed) => {
    const result = editor();
    act(() => result.current.enter());
    act(() => change(result));
    expect(result.current.changed).toBe(changed);
  });
});

describe("saving", () => {
  it("writes the corrected text with voices and names", async () => {
    const result = editor();
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, " Hi there "));
    act(() => result.current.changeSegmentSpeaker(1, "SPEAKER_0"));
    act(() => result.current.renameVoice("SPEAKER_1", "  Bob "));
    await save(result);
    expect(mockSaveTranscript).toHaveBeenCalledWith(PATH, expect.anything());
    expect(saved().segments.map((s) => [s.text, s.speaker])).toEqual([
      ["Hi there", "SPEAKER_0"],
      [" World", "SPEAKER_0"],
    ]);
    expect(saved().speaker_names).toEqual({ SPEAKER_0: "Alice", SPEAKER_1: "Bob" });
  });

  it("keeps the words of an emptied phrase and drops an emptied name", async () => {
    const result = editor();
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(1, ""));
    act(() => result.current.renameVoice("SPEAKER_0", ""));
    await save(result);
    expect(saved().segments[1].text).toBe(" World");
    expect(saved().speaker_names).toBeUndefined();
  });

  it("ends the editing, and the other screens read the corrected text", async () => {
    const result = editor();
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Corrected"));
    await save(result);
    expect(result.current).toMatchObject({ isEditing: false, isSaving: false });
    expect(useTranscripts.getState().byPath[PATH]?.segments[0].text).toBe("Corrected");
  });

  it.each([
    ["disk full", "disk full"],
    [new Error("system error"), "Failed to save. Try again."],
  ])("keeps the changes when it fails", async (failure, message) => {
    mockSaveTranscript.mockRejectedValue(failure);
    const result = editor();
    act(() => result.current.enter());
    act(() => result.current.changeSegmentText(0, "Changed"));
    await save(result);
    expect(result.current).toMatchObject({
      isEditing: true,
      changed: true,
      isSaving: false,
      saveError: message,
    });
    expect(texts(result)?.[0]).toBe("Changed");
    expect(useTranscripts.getState().byPath[PATH]).toBeUndefined();
  });

  it("writes nothing when nothing is being corrected", async () => {
    await save(editor());
    expect(mockSaveTranscript).not.toHaveBeenCalled();
  });
});
