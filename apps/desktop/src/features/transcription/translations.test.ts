import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { job } from "@/test/fixtures/job";
import { sampleTranscript } from "@/test/fixtures/transcript";
import { readTranscript, translateTranscript } from "./actions";
import { useTranscripts } from "./transcripts";
import { addTranslationToken, translate, useTranslations } from "./translations";

vi.mock("./actions", () => ({ readTranscript: vi.fn(), translateTranscript: vi.fn() }));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const done = () => useTranslations.getState().running["job-1"]?.done;
const say = (...tokens: string[]) => {
  for (const token of tokens) addTranslationToken({ id: "job-1", token });
};

beforeEach(() => {
  useTranslations.setState({ running: {}, failed: {} });
  useTranscripts.setState({ byPath: { "/t/pt.json": null }, errors: {} });
  useJobsStore.setState({ jobs: [job()] });
  useAppStore.setState({ writing: 0 });
  vi.mocked(readTranscript).mockReset().mockResolvedValue(sampleTranscript);
  vi.mocked(translateTranscript)
    .mockReset()
    .mockResolvedValue({ language: "Portuguese", path: "/t/pt.json" });
});

/** Starts one and keeps it going until `end` is called. */
function start(total = 3) {
  let end: (failure?: string) => void = () => {};
  vi.mocked(translateTranscript).mockReturnValue(
    new Promise((resolve, reject) => {
      end = (failure) =>
        failure ? reject(failure) : resolve({ language: "Portuguese", path: "/t/pt.json" });
    })
  );
  const over = translate("job-1", "Portuguese", "model", total);
  return async (failure?: string) => {
    end(failure);
    await over;
  };
}

describe("counting the phrases as they come", () => {
  it("counts a numbered line once it is complete, however it is cut", () => {
    start();
    say("1", ". Olá", " mundo");
    expect(done()).toBe(0);
    say("\n2. Como vai\n", "\n3) Bem");
    expect(done()).toBe(2);
    say("\n");
    expect(done()).toBe(3);
  });

  it("counts neither other lines nor more phrases than there are", () => {
    start(1);
    say("Here is the translation:\n", "and more\n");
    expect(done()).toBe(0);
    say("1. Olá\n2. Invented\n");
    expect(done()).toBe(1);
  });

  it("ignores tokens of another recording", () => {
    start();
    addTranslationToken({ id: "job-2", token: "1. x\n" });
    expect(done()).toBe(0);
  });
});

describe("translate", () => {
  it("keeps the new text, replacing what was read before", async () => {
    await translate("job-1", "Portuguese", "model", 3);
    expect(useJobsStore.getState().jobs[0].translations).toEqual({ Portuguese: "/t/pt.json" });
    expect(useTranscripts.getState().byPath["/t/pt.json"]).toEqual(sampleTranscript);
    expect(useTranslations.getState().running).toEqual({});
    expect(useAppStore.getState().writing).toBe(0);
  });

  it("does not start a second one for the same recording", async () => {
    const end = start();
    await translate("job-1", "French", "model", 3);
    expect(translateTranscript).toHaveBeenCalledOnce();
    await end();
  });

  it("says why it failed", async () => {
    const end = start();
    await end("Model not found");
    expect(useTranslations.getState()).toMatchObject({
      running: {},
      failed: { "job-1": "Model not found" },
    });
    expect(useJobsStore.getState().jobs[0].translations).toBeUndefined();
  });
});
