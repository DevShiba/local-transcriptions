import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveTextFile } from "@/features/transcription/actions";
import { useTranscripts } from "@/features/transcription/transcripts";
import { job } from "@/test/fixtures/job";
import { sampleTranscript } from "@/test/fixtures/transcript";
import { SaveDialog } from "./save-dialog";

vi.mock("@/features/transcription/actions", () => ({
  saveTextFile: vi.fn(),
  readTranscript: vi.fn(),
}));

const talk = job({ title: "Talk: one", translations: { Portuguese: "/t/pt.json" } });
const portuguese = {
  ...sampleTranscript,
  speaker_names: {},
  segments: sampleTranscript.segments.map((s, i) => ({ ...s, text: `frase ${i + 1}` })),
};

const written = () => vi.mocked(saveTextFile).mock.calls[0][0];

beforeEach(() => {
  vi.mocked(saveTextFile).mockReset().mockResolvedValue(true);
  useTranscripts.setState({ byPath: { "/t/pt.json": portuguese }, errors: {} });
});

function open() {
  const onClose = vi.fn();
  render(<SaveDialog job={talk} data={sampleTranscript} onClose={onClose} />);
  return { onClose, user: userEvent.setup() };
}

describe("saving a text as a file", () => {
  it("writes the chosen format in the chosen language, with the recording's names", async () => {
    const { user, onClose } = open();
    await user.click(screen.getByRole("radio", { name: /^Subtitles/ }));
    await user.selectOptions(screen.getByRole("combobox"), "Portuguese");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(written()).toMatchObject({
      suggestedName: "Talk_ one (Portuguese).srt",
      filterExt: "srt",
    });
    expect(written().content).toContain("00:00:02,000 --> 00:00:04,000\nBob: frase 2");
    expect(onClose).toHaveBeenCalled();
  });

  it("leaves out times and names when they are turned off", async () => {
    const { user } = open();
    await user.click(screen.getByRole("checkbox", { name: "With times" }));
    await user.click(screen.getByRole("checkbox", { name: "With names" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(written().content).toBe("Hello world\nHow are you today\nI am fine thanks");
    expect(written().suggestedName).toBe("Talk_ one.txt");
  });

  it.each([
    [/^Web subtitles/, "vtt", "WEBVTT\n\n00:00:00.000"],
    [/^Data/, "json", '"start_ms": 0'],
  ])("writes %s", async (name, ext, start) => {
    const { user } = open();
    await user.click(screen.getByRole("radio", { name }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(written().filterExt).toBe(ext);
    expect(written().content).toContain(start);
  });

  it("stays open with the reason when it cannot be written", async () => {
    vi.mocked(saveTextFile).mockRejectedValue("disk full");
    const { user, onClose } = open();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("alert")).toHaveTextContent("disk full");
    expect(onClose).not.toHaveBeenCalled();
  });
});
