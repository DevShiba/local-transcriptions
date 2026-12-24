import { beforeEach, describe, expect, it } from "vitest";
import type { JobMetadata } from "@/lib/types";
import { useNewJobStore } from "./store";

const completedJob: JobMetadata = {
  id: "job-1",
  title: "My Talk",
  status: "completed",
  language: "fr",
  input_path: "/audio/input.mp3",
  normalized_audio_path: "/audio/normalized.wav",
  speaker_segments_path: "/transcripts/segments.json",
  whisper_cli_path: "/bin/whisper",
  model_path: "/models/base",
  ffmpeg_path: "/bin/ffmpeg",
  created_at: "2024-01-01T00:00:00Z",
  tags: [],
};

beforeEach(() => {
  useNewJobStore.getState().reset();
});

describe("initial / reset state", () => {
  it("starts with expected defaults", () => {
    const s = useNewJobStore.getState();
    expect(s.inputMode).toBe("file");
    expect(s.filePath).toBeNull();
    expect(s.url).toBe("");
    expect(s.audioQuality).toBe("best");
    expect(s.title).toBe("");
    expect(s.diarize).toBe(true);
    expect(s.twoChannel).toBe(false);
    expect(s.language).toBe("auto");
    expect(s.whisperModel).toBeNull();
    expect(s.isRunning).toBe(false);
    expect(s.runError).toBeNull();
    expect(s.progress).toBeNull();
  });
  it("reset restores all fields to defaults", () => {
    useNewJobStore.getState().setFilePath("/some/file.mp3");
    useNewJobStore.getState().setTitle("My Title");
    useNewJobStore.getState().setRunning(true);
    useNewJobStore.getState().setRunError("boom");
    useNewJobStore.getState().reset();
    const s = useNewJobStore.getState();
    expect(s.filePath).toBeNull();
    expect(s.title).toBe("");
    expect(s.isRunning).toBe(false);
    expect(s.runError).toBeNull();
  });
});

describe("prefillFromJob", () => {
  it("sets filePath to normalized_audio_path when available", () => {
    useNewJobStore.getState().prefillFromJob(completedJob);
    expect(useNewJobStore.getState().filePath).toBe("/audio/normalized.wav");
  });
  it("falls back to input_path when normalized_audio_path is absent", () => {
    const noNorm = { ...completedJob, normalized_audio_path: undefined };
    useNewJobStore.getState().prefillFromJob(noNorm);
    expect(useNewJobStore.getState().filePath).toBe("/audio/input.mp3");
  });
  it("copies title from the job", () => {
    useNewJobStore.getState().prefillFromJob(completedJob);
    expect(useNewJobStore.getState().title).toBe("My Talk");
  });
  it("names an untitled recording after its source, not after the app's copy of the sound", () => {
    const noTitle = { ...completedJob, title: undefined };
    useNewJobStore.getState().prefillFromJob(noTitle);
    expect(useNewJobStore.getState().title).toBe("input");
  });
  it("copies language from the job", () => {
    useNewJobStore.getState().prefillFromJob(completedJob);
    expect(useNewJobStore.getState().language).toBe("fr");
  });
  it("sets diarize=true when speaker_segments_path is present", () => {
    useNewJobStore.getState().prefillFromJob(completedJob);
    expect(useNewJobStore.getState().diarize).toBe(true);
  });
  it("sets diarize=false when speaker_segments_path is absent", () => {
    const noSegments = { ...completedJob, speaker_segments_path: undefined };
    useNewJobStore.getState().prefillFromJob(noSegments);
    expect(useNewJobStore.getState().diarize).toBe(false);
  });
  it("always resets isRunning and runError", () => {
    useNewJobStore.getState().setRunning(true);
    useNewJobStore.getState().setRunError("previous error");
    useNewJobStore.getState().prefillFromJob(completedJob);
    expect(useNewJobStore.getState().isRunning).toBe(false);
    expect(useNewJobStore.getState().runError).toBeNull();
  });
  it("forces inputMode to file", () => {
    useNewJobStore.getState().setInputMode("url");
    useNewJobStore.getState().prefillFromJob(completedJob);
    expect(useNewJobStore.getState().inputMode).toBe("file");
  });
});

describe("individual setters", () => {
  it("setFilePath", () => {
    useNewJobStore.getState().setFilePath("/new/path.mp3");
    expect(useNewJobStore.getState().filePath).toBe("/new/path.mp3");
  });
  it("setUrl", () => {
    useNewJobStore.getState().setUrl("https://example.com/audio");
    expect(useNewJobStore.getState().url).toBe("https://example.com/audio");
  });
  it("setProgress", () => {
    useNewJobStore.getState().setProgress({ stage: "transcribing", pct: 50 });
    expect(useNewJobStore.getState().progress).toEqual({ stage: "transcribing", pct: 50 });
  });
  it("setProgress accepts null", () => {
    useNewJobStore.getState().setProgress({ stage: "done", pct: 100 });
    useNewJobStore.getState().setProgress(null);
    expect(useNewJobStore.getState().progress).toBeNull();
  });
});
