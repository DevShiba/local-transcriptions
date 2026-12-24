import { describe, expect, it } from "vitest";
import type { TranscriptData } from "@/lib/types";
import {
  copyText,
  formatAsJson,
  formatAsSrt,
  formatAsTxt,
  formatAsVtt,
  formatSpeakerLabel,
  resolveDisplayName,
} from "./export-utils";

const transcript: TranscriptData = {
  schema_version: 1,
  job_id: "j1",
  language: "en",
  input_path: "/audio/test.mp3",
  speaker_names: { SPEAKER_0: "Alice" },
  segments: [
    { start_ms: 0, end_ms: 2_000, text: " Hello world ", speaker: "SPEAKER_0" },
    { start_ms: 2_000, end_ms: 4_000, text: " How are you ", speaker: "SPEAKER_1" },
  ],
};

describe("formatSpeakerLabel", () => {
  it("converts SPEAKER_0 to Voice 1 (counted from 1)", () => {
    expect(formatSpeakerLabel("SPEAKER_0")).toBe("Voice 1");
  });
  it("converts SPEAKER_5 to Voice 6", () => {
    expect(formatSpeakerLabel("SPEAKER_5")).toBe("Voice 6");
  });
  it("returns the value unchanged when there is no digit suffix", () => {
    expect(formatSpeakerLabel("Alice")).toBe("Alice");
  });
});

describe("resolveDisplayName", () => {
  const names = { SPEAKER_0: "Alice" };

  it("returns null for null speaker", () => {
    expect(resolveDisplayName(null, names)).toBeNull();
  });
  it("returns the custom name when speaker is in the names dict", () => {
    expect(resolveDisplayName("SPEAKER_0", names)).toBe("Alice");
  });
  it("falls back to formatSpeakerLabel when speaker is not in the dict", () => {
    expect(resolveDisplayName("SPEAKER_1", names)).toBe("Voice 2");
  });
});

describe("formatAsTxt", () => {
  it("renders text only when timestamps and speakers are both off", () => {
    const result = formatAsTxt(transcript, { timestamps: false, speakers: false }, {});
    expect(result).toBe("Hello world\nHow are you");
  });
  it("trims segment text whitespace", () => {
    const result = formatAsTxt(transcript, { timestamps: false, speakers: false }, {});
    expect(result.split("\n")[0]).toBe("Hello world");
  });
  it("prepends timestamp when timestamps=true", () => {
    const result = formatAsTxt(transcript, { timestamps: true, speakers: false }, {});
    expect(result).toContain("[0:00]");
  });
  it("prepends resolved speaker label when speakers=true", () => {
    const result = formatAsTxt(
      transcript,
      { timestamps: false, speakers: true },
      { SPEAKER_0: "Alice" }
    );
    expect(result).toContain("Alice:");
    expect(result).toContain("Voice 2:");
  });
  it("joins segments with newline", () => {
    const result = formatAsTxt(transcript, { timestamps: false, speakers: false }, {});
    expect(result.split("\n")).toHaveLength(2);
  });
});

describe("formatAsSrt", () => {
  it("starts the counter at 1", () => {
    const result = formatAsSrt(transcript, { timestamps: true, speakers: false }, {});
    expect(result).toMatch(/^1\n/);
  });
  it("uses HH:MM:SS,mmm timestamp format", () => {
    const result = formatAsSrt(transcript, { timestamps: true, speakers: false }, {});
    expect(result).toContain("00:00:00,000 --> 00:00:02,000");
  });
  it("separates entries with a blank line", () => {
    const result = formatAsSrt(transcript, { timestamps: true, speakers: false }, {});
    expect(result.split("\n\n")).toHaveLength(2);
  });
  it("prepends speaker label when speakers=true", () => {
    const result = formatAsSrt(
      transcript,
      { timestamps: true, speakers: true },
      { SPEAKER_0: "Alice" }
    );
    expect(result).toContain("Alice: Hello world");
  });
  it("increments counter for each segment", () => {
    const result = formatAsSrt(transcript, { timestamps: true, speakers: false }, {});
    const blocks = result.split("\n\n");
    expect(blocks[0]).toMatch(/^1\n/);
    expect(blocks[1]).toMatch(/^2\n/);
  });
});

describe("formatAsVtt", () => {
  it("starts with the WEBVTT header", () => {
    const result = formatAsVtt(transcript, { timestamps: true, speakers: false }, {});
    expect(result).toMatch(/^WEBVTT\n/);
  });
  it("uses a dot separator instead of comma in timestamps", () => {
    const result = formatAsVtt(transcript, { timestamps: true, speakers: false }, {});
    expect(result).toContain("00:00:00.000 --> 00:00:02.000");
    expect(result).not.toContain(",");
  });
  it("wraps speaker in <v label> tag when speakers=true", () => {
    const result = formatAsVtt(
      transcript,
      { timestamps: true, speakers: true },
      { SPEAKER_0: "Alice" }
    );
    expect(result).toContain("<v Alice>Hello world");
  });
});

describe("formatAsJson", () => {
  it("includes schema_version and all segments", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: false, speakers: false }));
    expect(obj.schema_version).toBe(1);
    expect(obj.segments).toHaveLength(2);
  });
  it("omits start_ms and end_ms when timestamps=false", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: false, speakers: false }));
    expect(obj.segments[0]).not.toHaveProperty("start_ms");
    expect(obj.segments[0]).not.toHaveProperty("end_ms");
  });
  it("includes start_ms and end_ms when timestamps=true", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: true, speakers: false }));
    expect(obj.segments[0].start_ms).toBe(0);
    expect(obj.segments[0].end_ms).toBe(2_000);
  });
  it("omits speaker field when speakers=false", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: false, speakers: false }));
    expect(obj.segments[0]).not.toHaveProperty("speaker");
  });
  it("includes speaker field when speakers=true and speaker is present", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: false, speakers: true }));
    expect(obj.segments[0].speaker).toBe("SPEAKER_0");
  });
  it("always includes text", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: false, speakers: false }));
    expect(obj.segments[0].text).toBe(" Hello world ");
  });
  it("omits speaker_names from output when dict is empty", () => {
    const noNames: TranscriptData = { ...transcript, speaker_names: {} };
    const obj = JSON.parse(formatAsJson(noNames, { timestamps: false, speakers: true }));
    expect(obj).not.toHaveProperty("speaker_names");
  });
  it("includes speaker_names when non-empty and speakers=true", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: false, speakers: true }));
    expect(obj.speaker_names).toEqual({ SPEAKER_0: "Alice" });
  });
  it("omits speaker_names even when non-empty if speakers=false", () => {
    const obj = JSON.parse(formatAsJson(transcript, { timestamps: false, speakers: false }));
    expect(obj).not.toHaveProperty("speaker_names");
  });
  it("produces valid JSON", () => {
    expect(() =>
      JSON.parse(formatAsJson(transcript, { timestamps: true, speakers: true }))
    ).not.toThrow();
  });
});

describe("copyText", () => {
  it("copies plain lines, with times when asked", () => {
    expect(copyText(transcript, "text", true)).toBe(
      "[0:00] Alice: Hello world\n[0:02] Voice 2: How are you"
    );
  });
  it("copies data with the names as they are shown", () => {
    expect(JSON.parse(copyText(transcript, "json", false))).toEqual([
      { speaker: "Alice", text: "Hello world" },
      { speaker: "Voice 2", text: "How are you" },
    ]);
  });
});
