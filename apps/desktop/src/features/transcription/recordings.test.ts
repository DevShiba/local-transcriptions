import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { job } from "@/test/fixtures/job";
import { deleteAllJobs, deleteJob, deleteJobAudio } from "./actions";
import { again, removeAll, removeRecording, removeSound } from "./recordings";
import { useNewJobStore } from "./store";

vi.mock("./actions", () => ({
  deleteJob: vi.fn(),
  deleteAllJobs: vi.fn(),
  deleteJobAudio: vi.fn(),
  updateJobTags: vi.fn(),
  updateJobTitle: vi.fn(),
}));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const three = [job({ id: "a" }), job({ id: "b" }), job({ id: "c" })];
const places = { a: "key-a", b: "key-b", c: "key-c" };
const ids = () => useJobsStore.getState().jobs.map((j) => j.id);

beforeEach(() => {
  vi.mocked(deleteJob).mockReset().mockResolvedValue(undefined);
  vi.mocked(deleteAllJobs).mockReset().mockResolvedValue(undefined);
  vi.mocked(deleteJobAudio).mockReset().mockResolvedValue(undefined);
  useJobsStore.setState({ jobs: three });
  useSettingsStore.setState({ places });
  useAppStore.setState({ view: "text", selectedJobId: "b" });
  useNewJobStore.getState().reset();
});

describe("removeRecording", () => {
  it("deletes it, forgets its place and shows the next one", async () => {
    await removeRecording("b");
    expect(deleteJob).toHaveBeenCalledWith("b");
    expect(ids()).toEqual(["a", "c"]);
    expect(useSettingsStore.getState().places).toEqual({ a: "key-a", c: "key-c" });
    expect(useAppStore.getState()).toMatchObject({ view: "main", selectedJobId: "c" });
  });

  it("shows the one before when the last is deleted", async () => {
    useAppStore.setState({ selectedJobId: "c" });
    await removeRecording("c");
    expect(useAppStore.getState().selectedJobId).toBe("b");
  });

  it("keeps the place when the files could not be deleted", async () => {
    vi.mocked(deleteJob).mockRejectedValue("locked");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await removeRecording("b");
    expect(useSettingsStore.getState().places).toEqual(places);
  });
});

describe("removeAll", () => {
  it("deletes everything and forgets every place", async () => {
    await removeAll();
    expect(deleteAllJobs).toHaveBeenCalled();
    expect(ids()).toEqual([]);
    expect(useSettingsStore.getState().places).toEqual({});
    expect(useAppStore.getState()).toMatchObject({ view: "main", selectedJobId: null });
  });
});

describe("removeSound", () => {
  it("removes the app's copy and keeps the recording", async () => {
    await removeSound("b");
    expect(deleteJobAudio).toHaveBeenCalledWith("b");
    expect(ids()).toEqual(["a", "b", "c"]);
    expect(useJobsStore.getState().jobs[1].normalized_audio_path).toBeUndefined();
  });
});

describe("again", () => {
  it("opens the form filled in from the recording", () => {
    again(job({ title: "Talk" }));
    expect(useAppStore.getState().view).toBe("new");
    expect(useNewJobStore.getState().title).toBe("Talk");
  });

  it("does not disturb a recording that is being made", () => {
    useNewJobStore.setState({ isRunning: true, title: "Running" });
    again(job({ title: "Talk" }));
    expect(useNewJobStore.getState()).toMatchObject({ isRunning: true, title: "Running" });
    expect(useAppStore.getState().view).toBe("text");
  });
});
