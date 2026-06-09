import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SearchBar } from "./search-bar";

function renderSearchBar(overrides: Record<string, unknown> = {}) {
  const props = {
    query: "",
    onQueryChange: vi.fn(),
    matchIndex: 0,
    matchCount: 0,
    onNext: vi.fn(),
    onPrev: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<SearchBar {...(props as Parameters<typeof SearchBar>[0])} />);
  return props;
}

describe("auto-focus", () => {
  it("focuses the input on mount", () => {
    renderSearchBar();
    expect(screen.getByRole("textbox")).toHaveFocus();
  });
});

describe("typing", () => {
  it("calls onQueryChange on each keystroke with the updated input value", async () => {
    const user = userEvent.setup();
    const props = renderSearchBar();
    // Input is a controlled component — each keystroke fires onChange with that character's value.
    // The query prop does not update in this test (no stateful wrapper), so we assert
    // the first character is received correctly rather than an accumulated string.
    await user.type(screen.getByRole("textbox"), "h");
    expect(props.onQueryChange).toHaveBeenCalledWith("h");
  });
});

describe("keyboard shortcuts", () => {
  it("calls onClose when Escape is pressed", async () => {
    const user = userEvent.setup();
    const props = renderSearchBar();
    await user.keyboard("{Escape}");
    expect(props.onClose).toHaveBeenCalledOnce();
  });
  it("calls onNext when Enter is pressed", async () => {
    const user = userEvent.setup();
    const props = renderSearchBar();
    await user.click(screen.getByRole("textbox"));
    await user.keyboard("{Enter}");
    expect(props.onNext).toHaveBeenCalledOnce();
  });
  it("calls onPrev when Shift+Enter is pressed", async () => {
    const user = userEvent.setup();
    const props = renderSearchBar();
    await user.click(screen.getByRole("textbox"));
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(props.onPrev).toHaveBeenCalledOnce();
  });
});

describe("navigation buttons", () => {
  it("next button calls onNext", async () => {
    const user = userEvent.setup();
    const props = renderSearchBar({ query: "hello", matchCount: 3 });
    await user.click(screen.getByRole("button", { name: "Next match" }));
    expect(props.onNext).toHaveBeenCalledOnce();
  });
  it("prev button calls onPrev", async () => {
    const user = userEvent.setup();
    const props = renderSearchBar({ query: "hello", matchCount: 3 });
    await user.click(screen.getByRole("button", { name: "Previous match" }));
    expect(props.onPrev).toHaveBeenCalledOnce();
  });
  it("next and prev are disabled when matchCount is 0", () => {
    renderSearchBar({ query: "hello", matchCount: 0 });
    expect(screen.getByRole("button", { name: "Next match" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous match" })).toBeDisabled();
  });
  it("close button calls onClose", async () => {
    const user = userEvent.setup();
    const props = renderSearchBar();
    await user.click(screen.getByRole("button", { name: "Close search" }));
    expect(props.onClose).toHaveBeenCalledOnce();
  });
});

describe("match counter", () => {
  it("displays '2 / 5' when matchIndex=1 and matchCount=5", () => {
    renderSearchBar({ query: "hello", matchIndex: 1, matchCount: 5 });
    expect(screen.getByText("2 / 5")).toBeInTheDocument();
  });
  it("displays 'No results' when query is non-empty but matchCount=0", () => {
    renderSearchBar({ query: "xyz", matchCount: 0 });
    expect(screen.getByText("No results")).toBeInTheDocument();
  });
  it("hides the counter entirely when query is empty", () => {
    renderSearchBar({ query: "", matchCount: 0 });
    expect(screen.queryByText("No results")).not.toBeInTheDocument();
    expect(screen.queryByText(/\//)).not.toBeInTheDocument();
  });
});
