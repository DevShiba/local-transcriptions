import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Summary } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { job } from "@/test/fixtures/job";
import { deleteSummary, generateSummary } from "./actions";
import { addSummaryToken, removeSummaries, useSummaries, writeSummary } from "./summaries";

vi.mock("./actions", () => ({
  deleteSummary: vi.fn(),
  generateSummary: vi.fn(),
  loadAllSummaries: vi.fn(),
}));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const summary = (id: string): Summary => ({
  id,
  job_ids: ["a"],
  prompt: id,
  language: "English",
  model: "m",
  content: "",
  created_at: "2026-01-01T00:00:00Z",
});

const form = {
  prompt: " What was agreed? ",
  recordings: ["b", "a"],
  language: "French",
  model: "m",
};
const ids = () => useSummaries.getState().list?.map((s) => s.id);

beforeEach(() => {
  vi.mocked(deleteSummary).mockReset().mockResolvedValue(undefined);
  vi.mocked(generateSummary).mockReset();
  useSummaries.setState({ list: [summary("old")], form, writing: null, open: null, error: null });
  useJobsStore.setState({
    jobs: [
      job({ id: "a", transcript_json_path: "/a.json" }),
      job({ id: "b", transcript_json_path: "/b.json" }),
    ],
  });
  useAppStore.setState({ writing: 0 });
});

describe("writeSummary", () => {
  it("collects the text as it comes and opens the finished summary", async () => {
    let finish: (s: Summary) => void = () => {};
    vi.mocked(generateSummary).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const written = writeSummary();

    const { id } = useSummaries.getState().writing ?? { id: "" };
    addSummaryToken({ id, token: "Three " });
    addSummaryToken({ id: "another", token: "no" });
    addSummaryToken({ id, token: "things." });
    expect(useSummaries.getState().writing?.text).toBe("Three things.");
    expect(useAppStore.getState().writing).toBe(1);
    expect(generateSummary).toHaveBeenCalledWith(
      expect.objectContaining({
        jobIds: ["b", "a"],
        transcriptJsonPaths: ["/b.json", "/a.json"],
        prompt: "What was agreed?",
        language: "French",
      })
    );

    finish(summary("new"));
    await written;
    expect(ids()).toEqual(["new", "old"]);
    expect(useSummaries.getState()).toMatchObject({ open: "new", writing: null, form: null });
    expect(useAppStore.getState().writing).toBe(0);
  });

  it("gives the question back when it fails", async () => {
    vi.mocked(generateSummary).mockRejectedValue("Ollama stopped");
    await writeSummary();
    expect(useSummaries.getState()).toMatchObject({
      form,
      writing: null,
      error: "Ollama stopped",
    });
  });
});

describe("a run that fails after the person has moved on", () => {
  it("leaves a new question as typed and still names the one that failed", async () => {
    let fail: (reason: string) => void = () => {};
    vi.mocked(generateSummary).mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const written = writeSummary();
    const next = { ...form, prompt: "And who decides?" };
    useSummaries.setState({ form: next, open: null });

    fail("Ollama stopped");
    await written;
    expect(useSummaries.getState()).toMatchObject({ form: next, writing: null });
    expect(useSummaries.getState().error).toBe("“What was agreed?”: Ollama stopped");
  });
});

describe("removeSummaries", () => {
  it("deletes only what it was given", async () => {
    useSummaries.setState({ list: [summary("x"), summary("y")], open: "x" });
    await removeSummaries([summary("x")]);
    expect(deleteSummary).toHaveBeenCalledExactlyOnceWith("a", "x");
    expect(ids()).toEqual(["y"]);
    expect(useSummaries.getState().open).toBeNull();
  });

  it("keeps in the list one that could not be deleted", async () => {
    vi.mocked(deleteSummary).mockImplementation(async (_, id) => {
      if (id === "y") throw "locked";
    });
    useSummaries.setState({ list: [summary("x"), summary("y")] });
    await removeSummaries([summary("x"), summary("y")]);
    expect(ids()).toEqual(["y"]);
    expect(useSummaries.getState().error).toBe("locked");
  });
});
