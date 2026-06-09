import { describe, expect, it } from "vitest";
import type { JobMetadata } from "./types";
import { displayName, formatMs, timeAgo } from "./types";

const baseJob: JobMetadata = {
  id: "j1",
  status: "completed",
  language: "en",
  input_path: "/audio/test.mp3",
  whisper_cli_path: "/bin/whisper",
  model_path: "/models/base",
  ffmpeg_path: "/bin/ffmpeg",
  created_at: "2024-01-01T00:00:00Z",
  tags: [],
};

describe("displayName", () => {
  it("returns title when present", () => {
    expect(displayName({ ...baseJob, title: "My Recording" })).toBe("My Recording");
  });
  it("strips extension from unix path when no title", () => {
    expect(displayName({ ...baseJob, input_path: "/home/user/audio/talk.mp3" })).toBe("talk");
  });
  it("strips extension from windows-style path", () => {
    expect(displayName({ ...baseJob, input_path: "C:\\Users\\audio\\talk.wav" })).toBe("talk");
  });
  it("returns filename without extension when no directory separator", () => {
    expect(displayName({ ...baseJob, input_path: "audio.flac" })).toBe("audio");
  });
  it("returns filename as-is when there is no extension", () => {
    expect(displayName({ ...baseJob, input_path: "/audio/recording" })).toBe("recording");
  });
  it("strips only the last extension (not all dots)", () => {
    expect(displayName({ ...baseJob, input_path: "/audio/my.talk.mp3" })).toBe("my.talk");
  });
});

describe("formatMs", () => {
  it("formats zero as 0:00", () => {
    expect(formatMs(0)).toBe("0:00");
  });
  it("formats seconds only", () => {
    expect(formatMs(59_000)).toBe("0:59");
  });
  it("pads seconds with leading zero", () => {
    expect(formatMs(65_000)).toBe("1:05");
  });
  it("formats minutes and seconds without hour prefix", () => {
    expect(formatMs(90_000)).toBe("1:30");
  });
  it("does not show hour prefix below one hour", () => {
    expect(formatMs(3_599_000)).toBe("59:59");
  });
  it("formats exactly one hour", () => {
    expect(formatMs(3_600_000)).toBe("1:00:00");
  });
  it("formats hours, minutes, and seconds", () => {
    expect(formatMs(3_661_000)).toBe("1:01:01");
  });
  it("pads minutes with leading zero in hh:mm:ss format", () => {
    expect(formatMs(3_605_000)).toBe("1:00:05");
  });
});

describe("timeAgo", () => {
  it("returns 'just now' for less than one minute ago", () => {
    const thirtySecondsAgo = new Date(Date.now() - 30_000).toISOString();
    expect(timeAgo(thirtySecondsAgo)).toBe("just now");
  });
  it("returns minutes ago", () => {
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60_000).toISOString();
    expect(timeAgo(thirtyMinsAgo)).toBe("30m ago");
  });
  it("returns hours ago", () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();
    expect(timeAgo(twoHoursAgo)).toBe("2h ago");
  });
  it("returns days ago", () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString();
    expect(timeAgo(threeDaysAgo)).toBe("3d ago");
  });
  it("returns 1m ago at exactly one minute", () => {
    const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
    expect(timeAgo(oneMinuteAgo)).toBe("1m ago");
  });
});
