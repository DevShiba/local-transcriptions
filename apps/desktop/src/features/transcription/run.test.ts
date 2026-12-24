import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { job } from "@/test/fixtures/job";
import { loadJobs, startTranscription } from "./actions";
import { runNewJob } from "./run";
import { useNewJobStore } from "./store";

vi.mock("./actions", () => ({ startTranscription: vi.fn(), loadJobs: vi.fn() }));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const old = job({ id: "old" });
const made = job({ id: "made" });

beforeEach(() => {
  vi.mocked(startTranscription).mockReset().mockResolvedValue(made);
  vi.mocked(loadJobs).mockReset();
  useJobsStore.setState({ jobs: [old] });
  useSettingsStore.setState({ places: {}, diarizationModel: "pyannote/model" });
  useAppStore.setState({ view: "new", selectedJobId: null });
  useNewJobStore.getState().reset();
  useNewJobStore.setState({ filePath: "/a.mp3", title: "Talk" });
});

describe("runNewJob", () => {
  it("keeps the place shown on the form for the new recording", async () => {
    const key = useNewJobStore.getState().placeKey;
    await runNewJob(true);
    expect(useSettingsStore.getState().places).toEqual({ made: key });
    expect(useAppStore.getState()).toMatchObject({ view: "main", selectedJobId: "made" });
    expect(useNewJobStore.getState().placeKey).not.toBe(key);
  });

  it("leaves whoever is looking at another recording there", async () => {
    vi.mocked(startTranscription).mockImplementation(async () => {
      useAppStore.getState().go("main");
      return made;
    });
    await runNewJob(true);
    expect(useAppStore.getState()).toMatchObject({ view: "main", selectedJobId: "old" });
  });

  it("goes back to the form with the reason and reloads the list when it fails", async () => {
    const failed = job({ id: "made", status: "failed" });
    vi.mocked(startTranscription).mockRejectedValue("whisper failed");
    vi.mocked(loadJobs).mockResolvedValue([failed, old]);
    await runNewJob(true);
    expect(useNewJobStore.getState()).toMatchObject({
      runError: "whisper failed",
      isRunning: false,
      filePath: "/a.mp3",
    });
    expect(useJobsStore.getState().jobs).toEqual([failed, old]);
    expect(useAppStore.getState()).toMatchObject({ view: "new", selectedJobId: "old" });
  });

  it("asks for no voices when they cannot be told apart", async () => {
    await runNewJob(false);
    expect(startTranscription).toHaveBeenCalledWith(
      expect.objectContaining({ diarize: false, numSpeakers: null, diarizationModel: null })
    );
  });

  it("splits a stereo file without the voice model", async () => {
    useNewJobStore.setState({ twoChannel: true });
    await runNewJob(false);
    expect(startTranscription).toHaveBeenCalledWith(
      expect.objectContaining({ twoChannel: true, diarize: false, diarizationModel: null })
    );
  });

  it("sends an exact count only when one was asked for", async () => {
    useNewJobStore.setState({ speakerMode: "manual", numSpeakers: 3 });
    await runNewJob(true);
    expect(startTranscription).toHaveBeenCalledWith(
      expect.objectContaining({
        diarize: true,
        numSpeakers: 3,
        diarizationModel: "pyannote/model",
      })
    );
  });

  it("never sends the stereo split with a link", async () => {
    useNewJobStore.setState({
      inputMode: "url",
      url: "https://youtu.be/x",
      filePath: null,
      twoChannel: true,
    });
    await runNewJob(true);
    expect(startTranscription).toHaveBeenCalledWith(
      expect.objectContaining({ ytdlpUrl: "https://youtu.be/x", twoChannel: false })
    );
  });
});
