import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteSummary,
  listOllamaModels,
  loadAllSummaries,
  ollamaIsHere,
} from "@/features/transcription/actions";
import { useSummaries } from "@/features/transcription/summaries";
import type { Summary } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { job } from "@/test/fixtures/job";
import { Summaries } from "./summaries";

vi.mock("@/features/transcription/actions", () => ({
  deleteSummary: vi.fn(),
  loadAllSummaries: vi.fn(),
  exportSummary: vi.fn(),
  listOllamaModels: vi.fn(),
  ollamaIsHere: vi.fn(),
}));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const summary = (id: string): Summary => ({
  id,
  job_ids: ["job-1"],
  prompt: `Question ${id}`,
  language: "English",
  model: "m",
  content: "<img src=x onerror=alert(1)>",
  created_at: "2026-01-01T00:00:00Z",
});
const two = [summary("x"), summary("y")];

beforeEach(() => {
  vi.mocked(deleteSummary).mockReset().mockResolvedValue(undefined);
  vi.mocked(loadAllSummaries).mockReset().mockResolvedValue(two);
  vi.mocked(listOllamaModels).mockReset().mockResolvedValue([]);
  vi.mocked(ollamaIsHere).mockReset().mockResolvedValue(true);
  useAppStore.setState({ summarize: null });
  useSummaries.setState({ list: two, form: null, writing: null, open: null, word: "", tags: [] });
  useJobsStore.setState({ jobs: [job()] });
});

describe("deleting summaries", () => {
  it("asks before deleting one, and keeps it on No", async () => {
    const user = userEvent.setup();
    render(<Summaries />);
    await user.click(screen.getByRole("button", { name: /Question x/ }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(deleteSummary).not.toHaveBeenCalled();
  });

  it("asks before deleting all of them", async () => {
    const user = userEvent.setup();
    render(<Summaries />);
    await user.click(screen.getByRole("button", { name: "Delete all 2 summaries" }));
    expect(deleteSummary).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete all" }));
    expect(deleteSummary).toHaveBeenCalledTimes(2);
    expect(useSummaries.getState().list).toEqual([]);
  });
});

const asked = { prompt: "Half a ques", recordings: ["job-1"], language: "English", model: "m" };
const writing = { id: "w", recordings: ["job-1"], prompt: "Being asked", text: "So far." };

it("keeps a half-written question on Escape, wherever the focus is", () => {
  useSummaries.setState({ form: asked });
  render(<Summaries />);
  // Prevented: the app's own Escape does not leave the page either.
  expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(false);
  expect(useSummaries.getState().form).toEqual(asked);
});

describe("while a summary is being written", () => {
  beforeEach(() => useSummaries.setState({ writing, open: "w" }));

  it("lets the older ones be read, and leads back to the writing", async () => {
    const user = userEvent.setup();
    render(<Summaries />);
    expect(screen.getByText("So far.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "All summaries" }));
    const entries = screen.getAllByRole("button", { name: /Being asked|Question/ });
    expect(entries[0]).toHaveTextContent("Being asked");
    await user.click(screen.getByRole("button", { name: /Question x/ }));
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Being asked/ }));
    expect(screen.getByText("So far.")).toBeInTheDocument();
  });

  it("shows the form asked for from a recording, which waits its turn", () => {
    useAppStore.setState({ summarize: "job-1" });
    render(<Summaries />);
    const question = screen.getByRole("textbox", { name: "What do you want to know?" });
    fireEvent.change(question, { target: { value: "Next" } });
    expect(screen.getByRole("button", { name: "Write it" })).toBeDisabled();
  });
});

it("does not say this computer when the model runs on another", async () => {
  vi.mocked(ollamaIsHere).mockResolvedValue(false);
  useSummaries.setState({ open: "x" });
  render(<Summaries />);
  expect(await screen.findByText(/on your Ollama computer/)).toBeInTheDocument();
});

it("keeps a typed question when another recording asks to be summarized", () => {
  const form = { prompt: "What was decided?", recordings: ["job-1"], language: "English" };
  useSummaries.setState({ writing: null, open: null, form: { ...form, model: "m" } });
  useAppStore.setState({ summarize: "job-2" });
  render(<Summaries />);
  expect(useSummaries.getState().form?.prompt).toBe("What was decided?");
  expect(useSummaries.getState().form?.recordings).toEqual(["job-1", "job-2"]);
});
