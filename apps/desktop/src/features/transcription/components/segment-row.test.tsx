import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { TranscriptSegment } from "@/lib/types";
import { SegmentRow } from "./segment-row";

const segment: TranscriptSegment = {
  start_ms: 5_000,
  end_ms: 8_000,
  text: "Hello world",
  speaker: "SPEAKER_0",
};

function defaultProps(overrides: Record<string, unknown> = {}) {
  return {
    segment,
    index: 0,
    showSpeaker: false,
    prevSpeaker: null,
    speakerNames: {},
    speakers: ["SPEAKER_0", "SPEAKER_1"],
    isEditing: false,
    isActive: false,
    ...overrides,
  };
}

describe("display mode", () => {
  it("renders the segment text", () => {
    render(<SegmentRow {...(defaultProps() as Parameters<typeof SegmentRow>[0])} />);
    expect(screen.getByText("Hello world")).toBeInTheDocument();
  });
  it("renders the formatted timestamp", () => {
    render(<SegmentRow {...(defaultProps() as Parameters<typeof SegmentRow>[0])} />);
    expect(screen.getByText("0:05")).toBeInTheDocument();
  });
  it("renders timestamp as a plain span when no onTimestampClick is provided", () => {
    render(<SegmentRow {...(defaultProps() as Parameters<typeof SegmentRow>[0])} />);
    expect(screen.queryByRole("button", { name: /seek/i })).not.toBeInTheDocument();
  });
  it("renders timestamp as a clickable button when onTimestampClick is provided", () => {
    const fn = vi.fn();
    render(
      <SegmentRow
        {...(defaultProps({ onTimestampClick: fn }) as Parameters<typeof SegmentRow>[0])}
      />
    );
    // Accessible name comes from the button's text content (formatMs result), not the title attribute
    expect(screen.getByTitle("Seek to this position")).toBeInTheDocument();
  });
  it("calls onTimestampClick when the timestamp button is clicked", async () => {
    const user = userEvent.setup();
    const fn = vi.fn();
    render(
      <SegmentRow
        {...(defaultProps({ onTimestampClick: fn }) as Parameters<typeof SegmentRow>[0])}
      />
    );
    await user.click(screen.getByTitle("Seek to this position"));
    expect(fn).toHaveBeenCalledOnce();
  });
  it("applies data-segment-index attribute for scroll targeting", () => {
    const { container } = render(
      <SegmentRow {...(defaultProps({ index: 3 }) as Parameters<typeof SegmentRow>[0])} />
    );
    expect(container.querySelector("[data-segment-index='3']")).toBeInTheDocument();
  });
});

describe("edit mode", () => {
  it("renders a textarea containing the segment text", () => {
    render(
      <SegmentRow {...(defaultProps({ isEditing: true }) as Parameters<typeof SegmentRow>[0])} />
    );
    expect(screen.getByRole("textbox")).toHaveValue("Hello world");
  });
  it("calls onTextChange when the textarea value changes", async () => {
    const user = userEvent.setup();
    const fn = vi.fn();
    render(
      <SegmentRow
        {...(defaultProps({ isEditing: true, onTextChange: fn }) as Parameters<
          typeof SegmentRow
        >[0])}
      />
    );
    const textarea = screen.getByRole("textbox");
    await user.clear(textarea);
    await user.type(textarea, "Updated");
    expect(fn).toHaveBeenCalled();
  });
  it("renders a speaker select when showSpeaker=true in edit mode", () => {
    render(
      <SegmentRow
        {...(defaultProps({ isEditing: true, showSpeaker: true }) as Parameters<
          typeof SegmentRow
        >[0])}
      />
    );
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });
  it("calls onSpeakerChange with the new value when the select changes", async () => {
    const user = userEvent.setup();
    const fn = vi.fn();
    render(
      <SegmentRow
        {...(defaultProps({
          isEditing: true,
          showSpeaker: true,
          onSpeakerChange: fn,
        }) as Parameters<typeof SegmentRow>[0])}
      />
    );
    await user.selectOptions(screen.getByRole("combobox"), "SPEAKER_1");
    expect(fn).toHaveBeenCalledWith("SPEAKER_1");
  });
  it("does not render a speaker select when showSpeaker=false in edit mode", () => {
    render(
      <SegmentRow
        {...(defaultProps({ isEditing: true, showSpeaker: false }) as Parameters<
          typeof SegmentRow
        >[0])}
      />
    );
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});

describe("search highlight", () => {
  it("wraps matching text in a <mark> element when searchQuery is provided", () => {
    const { container } = render(
      <SegmentRow
        {...(defaultProps({ searchQuery: "world" }) as Parameters<typeof SegmentRow>[0])}
      />
    );
    expect(container.querySelector("mark")).toBeInTheDocument();
    expect(container.querySelector("mark")?.textContent).toBe("world");
  });
  it("does not render <mark> when searchQuery is absent", () => {
    const { container } = render(
      <SegmentRow {...(defaultProps() as Parameters<typeof SegmentRow>[0])} />
    );
    expect(container.querySelector("mark")).not.toBeInTheDocument();
  });
  it("does not render <mark> when searchQuery does not match", () => {
    const { container } = render(
      <SegmentRow {...(defaultProps({ searchQuery: "xyz" }) as Parameters<typeof SegmentRow>[0])} />
    );
    expect(container.querySelector("mark")).not.toBeInTheDocument();
  });
});

describe("speaker label in display mode", () => {
  it("resolves a custom speaker name from speakerNames dict", () => {
    render(
      <SegmentRow
        {...(defaultProps({
          showSpeaker: true,
          speakerNames: { SPEAKER_0: "Alice" },
        }) as Parameters<typeof SegmentRow>[0])}
      />
    );
    // The title on the speaker dot shows the display label
    const dot = document.querySelector("[title='Alice']");
    expect(dot).toBeInTheDocument();
  });
  it("falls back to formatted label when speaker not in dict", () => {
    render(
      <SegmentRow
        {...(defaultProps({
          showSpeaker: true,
          speakerNames: {},
        }) as Parameters<typeof SegmentRow>[0])}
      />
    );
    const dot = document.querySelector("[title='Speaker 1']");
    expect(dot).toBeInTheDocument();
  });
});
