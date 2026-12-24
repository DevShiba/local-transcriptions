import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { findRanges, highlightText } from "./transcript-utils.tsx";

const marks = (text: string, query: string) => {
  const { container } = render(<p>{highlightText(text, query)}</p>);
  expect(container.textContent).toBe(text);
  return [...container.querySelectorAll("mark")].map((m) => m.textContent);
};

describe("highlightText", () => {
  it.each([
    ["Hello world", "xyz", []],
    ["Hello world", "", []],
    ["Hello World", "hello", ["Hello"]],
    ["hi there hi", "hi", ["hi", "hi"]],
    ["hello world", " world ", ["world"]],
    ["A Ação, a acao", "ação", ["Ação", "acao"]],
  ])("marks %s for %s", (text, query, expected) => {
    expect(marks(text, query)).toEqual(expected);
  });

  it("keeps the whole syllable when part of it matches", () => {
    expect(findRanges("한국", "하")).toEqual([[0, 1]]);
  });
});
