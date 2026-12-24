import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveTranscript } from "@/features/transcription/actions";
import { dropFile } from "@/features/transcription/files";
import { useNewJobStore } from "@/features/transcription/store";
import { useTranscripts } from "@/features/transcription/transcripts";
import { addTranslationToken, useTranslations } from "@/features/transcription/translations";
import type { TranscriptData } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { job } from "@/test/fixtures/job";
import { Page } from "./page";

vi.mock("@/features/transcription/actions", () => ({
  saveTranscript: vi.fn(),
  readTranscript: vi.fn(),
  translateTranscript: vi.fn(),
  listOllamaModels: vi.fn(),
  ollamaIsHere: vi.fn(async () => true),
  pickAudioFile: vi.fn(),
}));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const talk = job({ id: "talk", title: "Talk" });
const other = job({ id: "other", title: "Other" });
const path = talk.transcript_json_path as string;

const text: TranscriptData = {
  schema_version: 1,
  job_id: "talk",
  language: "pt",
  input_path: "/audio/a.mp3",
  segments: [
    { start_ms: 0, end_ms: 1000, text: " Ação, disse ela.", speaker: null },
    { start_ms: 1000, end_ms: 2000, text: " Nada mais.", speaker: null },
    { start_ms: 2000, end_ms: 3000, text: " A acao e a AÇÃO.", speaker: null },
  ],
};

beforeEach(() => {
  vi.mocked(saveTranscript).mockReset().mockResolvedValue(undefined);
  useJobsStore.setState({ jobs: [talk, other] });
  useTranscripts.setState({ byPath: { [path]: text }, errors: {} });
  useTranslations.setState({ running: {}, failed: {} });
  useNewJobStore.getState().reset();
  useAppStore.setState({
    view: "text",
    selectedJobId: "talk",
    editing: false,
    unsaved: false,
    leaving: null,
    jump: null,
  });
});

/** Opens the text for correcting and types over the second phrase. */
async function correct(words = "Tudo mais.") {
  const user = userEvent.setup();
  render(<Page />);
  await user.click(screen.getByRole("button", { name: "Edit" }));
  const phrase = screen.getAllByRole("textbox", { name: "Phrase" })[1];
  phrase.textContent = words;
  fireEvent.input(phrase);
  return user;
}

const question = () => screen.queryByRole("dialog", { name: "Leave without saving?" });
const typed = () => screen.getAllByRole("textbox", { name: "Phrase" })[1].textContent;

describe("leaving a correction that is not saved", () => {
  it.each([
    ["another screen", () => useAppStore.getState().go("main")],
    ["another recording", () => useAppStore.getState().show("other", "text")],
    ["a dropped file", () => dropFile("/b.mp3")],
    ["Escape", () => fireEvent.keyDown(document.body, { key: "Escape" })],
    ["Cancel", () => fireEvent.click(screen.getByRole("button", { name: "Cancel" }))],
  ])("asks first on %s, and keeps everything on No", async (_, leave) => {
    const user = await correct();
    act(leave);
    expect(question()).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(question()).not.toBeInTheDocument();
    expect(useAppStore.getState()).toMatchObject({ view: "text", selectedJobId: "talk" });
    expect(useNewJobStore.getState().filePath).toBeNull();
    expect(typed()).toBe("Tudo mais.");
  });

  it("goes where it was asked to on Leave, and nothing is written", async () => {
    const user = await correct();
    act(() => dropFile("/b.mp3"));
    await user.click(screen.getByRole("button", { name: "Leave" }));
    expect(useAppStore.getState()).toMatchObject({ view: "new", unsaved: false });
    expect(useNewJobStore.getState().filePath).toBe("/b.mp3");
    expect(saveTranscript).not.toHaveBeenCalled();
  });

  it("does not ask when the recording on screen is chosen again", async () => {
    await correct();
    act(() => useAppStore.getState().show("talk", "text"));
    expect(question()).not.toBeInTheDocument();
    expect(typed()).toBe("Tudo mais.");
  });

  it("does not ask when nothing was changed", async () => {
    await correct("Nada mais.");
    act(() => useAppStore.getState().go("main"));
    expect(useAppStore.getState().view).toBe("main");
  });

  it("saves what was typed, and then there is nothing to ask", async () => {
    const user = await correct();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(vi.mocked(saveTranscript).mock.calls[0][1].segments[1].text).toBe("Tudo mais.");
    expect(screen.getByText("Tudo mais.")).toBeInTheDocument();
    act(() => useAppStore.getState().go("main"));
    expect(useAppStore.getState().view).toBe("main");
  });
});

describe("switching between reading and correcting", () => {
  /** jsdom lays nothing out: phrases are 100 apart, under a heading the two views differ in. */
  function layOut() {
    vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => run(0));
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      const i = this.getAttribute("data-i");
      const heading = this.getAttribute("role") === "textbox" ? 300 : 100;
      const top = i === null ? 0 : heading + Number(i) * 100 - sheet().scrollTop;
      return { top, bottom: i === null ? 500 : top + 80 } as DOMRect;
    });
  }
  const sheet = () => document.getElementById("sheet") as HTMLElement;
  const scrollTo = (top: number) =>
    Object.defineProperty(sheet(), "scrollTop", { value: top, writable: true });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(["Save", "Cancel"])("keeps the reading position on Edit and on %s", async (out) => {
    const user = userEvent.setup();
    render(<Page />);
    layOut();
    // The second phrase is the first in sight, 20 above the top of the page.
    scrollTo(220);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(sheet().scrollTop).toBe(420);
    await user.click(screen.getByRole("button", { name: out }));
    expect(sheet().scrollTop).toBe(220);
  });
});

describe("finding", () => {
  async function find(word: string) {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Find" }));
    await user.type(screen.getByRole("searchbox", { name: "Find in this text" }), word);
    return user;
  }
  const count = () => screen.getByRole("status").textContent;
  const here = () => [...document.querySelectorAll("mark")].findIndex((m) => m.className);

  it("counts every match, ignoring case and accents", async () => {
    await find("acao");
    expect(count()).toBe("1 of 3");
    expect(document.querySelectorAll("mark")).toHaveLength(3);
  });

  it("walks them with Enter and Shift+Enter, round both ends", async () => {
    const user = await find("ação");
    await user.keyboard("{Enter}");
    expect([count(), here()]).toEqual(["2 of 3", 1]);
    await user.keyboard("{Enter}{Enter}");
    expect([count(), here()]).toEqual(["1 of 3", 0]);
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect([count(), here()]).toEqual(["3 of 3", 2]);
  });

  it("opens on the phrase chosen on the Find screen", () => {
    useAppStore.setState({ jump: { word: "acao", segment: 2 } });
    render(<Page />);
    expect(count()).toBe("2 of 3");
  });

  it("closes on Escape and stays on the text", async () => {
    const user = await find("nada");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(useAppStore.getState().view).toBe("text");
  });
});

describe("a translation being made", () => {
  beforeEach(() => {
    useTranslations.setState({
      running: { talk: { to: "English", done: 0, total: 3, rest: "" } },
      failed: {},
    });
  });
  const line = () => document.getElementById("trnote")?.textContent;

  it("says how far it is, also to who comes back to it", () => {
    const first = render(<Page />);
    expect(line()).toBe("Translating into English. Phrase 0 of 3.");
    first.unmount();

    addTranslationToken({ id: "talk", token: "1. Action, she said.\n2. Noth" });
    render(<Page />);
    expect(line()).toBe("Translating into English. Phrase 1 of 3.");
    act(() => addTranslationToken({ id: "talk", token: "ing more.\n" }));
    expect(line()).toBe("Translating into English. Phrase 2 of 3.");
  });
});
