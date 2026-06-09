import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TranscriptData } from "@/lib/types";
import { useTranscriptSearch } from "./use-transcript-search";

// scrollIntoView is not implemented in jsdom
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const transcript: TranscriptData = {
  schema_version: 1,
  job_id: "j1",
  language: "en",
  input_path: "/audio/a.mp3",
  segments: [
    { start_ms: 0, end_ms: 1_000, text: "Hello world", speaker: null },
    { start_ms: 1_000, end_ms: 2_000, text: "How are you today", speaker: null },
    { start_ms: 2_000, end_ms: 3_000, text: "Hello again", speaker: null },
  ],
};

describe("initial state", () => {
  it("starts closed with empty query and no matches", () => {
    const { result } = renderHook(() => useTranscriptSearch(null));
    expect(result.current.isOpen).toBe(false);
    expect(result.current.query).toBe("");
    expect(result.current.matchIndex).toBe(0);
    expect(result.current.matchingIndices).toEqual([]);
  });
});

describe("open / close", () => {
  it("open() sets isOpen to true", () => {
    const { result } = renderHook(() => useTranscriptSearch(null));
    act(() => result.current.open());
    expect(result.current.isOpen).toBe(true);
  });
  it("close() sets isOpen to false", () => {
    const { result } = renderHook(() => useTranscriptSearch(null));
    act(() => result.current.open());
    act(() => result.current.close());
    expect(result.current.isOpen).toBe(false);
  });
  it("close() resets query and matchIndex", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => {
      result.current.open();
      result.current.setQuery("hello");
    });
    act(() => result.current.close());
    expect(result.current.query).toBe("");
    expect(result.current.matchIndex).toBe(0);
  });
});

describe("search matching", () => {
  it("returns empty indices when activeData is null", () => {
    const { result } = renderHook(() => useTranscriptSearch(null));
    act(() => result.current.setQuery("hello"));
    expect(result.current.matchingIndices).toEqual([]);
  });
  it("returns empty indices for an empty query", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery(""));
    expect(result.current.matchingIndices).toEqual([]);
  });
  it("returns empty indices for a whitespace-only query", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("   "));
    expect(result.current.matchingIndices).toEqual([]);
  });
  it("returns matching segment indices case-insensitively", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("HELLO"));
    // segments 0 ("Hello world") and 2 ("Hello again") match
    expect(result.current.matchingIndices).toEqual([0, 2]);
  });
  it("returns empty indices when no segment matches", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("xyz123"));
    expect(result.current.matchingIndices).toEqual([]);
  });
  it("matches a substring within segment text", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("today"));
    expect(result.current.matchingIndices).toEqual([1]);
  });
});

describe("setQuery resets matchIndex", () => {
  it("resets matchIndex to 0 whenever the query changes", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("hello")); // matches [0, 2]
    act(() => result.current.next()); // matchIndex → 1
    expect(result.current.matchIndex).toBe(1);
    act(() => result.current.setQuery("how")); // different query
    expect(result.current.matchIndex).toBe(0);
  });
});

describe("navigation — next", () => {
  it("advances matchIndex by one", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("hello")); // [0, 2]
    act(() => result.current.next());
    expect(result.current.matchIndex).toBe(1);
  });
  it("wraps from the last match back to the first", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("hello")); // [0, 2]
    act(() => result.current.next()); // 0 → 1
    act(() => result.current.next()); // 1 → 0 (wrap)
    expect(result.current.matchIndex).toBe(0);
  });
  it("is a no-op when there are no matches", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.next());
    expect(result.current.matchIndex).toBe(0);
  });
});

describe("navigation — prev", () => {
  it("wraps from the first match to the last", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("hello")); // [0, 2], matchIndex=0
    act(() => result.current.prev()); // 0 → 1 (last index in 2-item array)
    expect(result.current.matchIndex).toBe(1);
  });
  it("decrements matchIndex by one when not at the start", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.setQuery("hello"));
    act(() => result.current.next()); // → 1
    act(() => result.current.prev()); // → 0
    expect(result.current.matchIndex).toBe(0);
  });
  it("is a no-op when there are no matches", () => {
    const { result } = renderHook(() => useTranscriptSearch(transcript));
    act(() => result.current.prev());
    expect(result.current.matchIndex).toBe(0);
  });
});
