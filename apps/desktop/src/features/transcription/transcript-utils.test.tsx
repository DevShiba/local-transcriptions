import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { highlightText, speakerColor } from "./transcript-utils.tsx";

describe("highlightText", () => {
  it("renders the full text without any <mark> when there is no match", () => {
    const { container } = render(highlightText("Hello world", "xyz"));
    expect(container.textContent).toBe("Hello world");
    expect(container.querySelector("mark")).not.toBeInTheDocument();
  });
  it("wraps a matching substring in a <mark> element", () => {
    const { container } = render(highlightText("Hello world", "world"));
    const mark = container.querySelector("mark");
    expect(mark).toBeInTheDocument();
    expect(mark?.textContent).toBe("world");
  });
  it("preserves the full text content around the match", () => {
    const { container } = render(highlightText("Hello world", "world"));
    expect(container.textContent).toBe("Hello world");
  });
  it("wraps multiple non-adjacent matches", () => {
    const { container } = render(highlightText("hi there hi", "hi"));
    expect(container.querySelectorAll("mark")).toHaveLength(2);
  });
  it("is case-insensitive (preserves original casing in mark)", () => {
    const { container } = render(highlightText("Hello World", "hello"));
    expect(container.querySelector("mark")?.textContent).toBe("Hello");
  });
  it("handles query at start of string", () => {
    const { container } = render(highlightText("hello world", "hello"));
    expect(container.querySelector("mark")?.textContent).toBe("hello");
    expect(container.textContent).toBe("hello world");
  });
  it("handles query at end of string", () => {
    const { container } = render(highlightText("hello world", "world"));
    expect(container.querySelectorAll("mark")).toHaveLength(1);
    expect(container.textContent).toBe("hello world");
  });
});

describe("speakerColor", () => {
  it("returns a string in hsl(...) format", () => {
    expect(speakerColor("SPEAKER_0")).toMatch(/^hsl\(\d+, 65%, 48%\)$/);
  });
  it("is deterministic — same input always yields the same color", () => {
    expect(speakerColor("SPEAKER_1")).toBe(speakerColor("SPEAKER_1"));
    expect(speakerColor("SPEAKER_0")).toBe(speakerColor("SPEAKER_0"));
  });
  it("produces different colors for different speaker indices", () => {
    expect(speakerColor("SPEAKER_0")).not.toBe(speakerColor("SPEAKER_1"));
  });
  it("handles a speaker with no digit suffix without throwing", () => {
    expect(() => speakerColor("Alice")).not.toThrow();
    expect(speakerColor("Alice")).toMatch(/^hsl\(/);
  });
});
