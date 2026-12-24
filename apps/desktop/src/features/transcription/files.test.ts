import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "@/store/app";
import { chooseFile, dropFile } from "./files";
import { useNewJobStore } from "./store";

vi.mock("./actions", () => ({ pickAudioFile: vi.fn() }));

beforeEach(() => {
  useNewJobStore.getState().reset();
  useAppStore.setState({ view: "main", unsaved: false, leaving: null });
});

describe("chooseFile", () => {
  it.each(["mp3", "mp4", "wav", "m4a", "ogg", "flac", "webm", "MP3"])("takes .%s", (ext) => {
    chooseFile(`/home/me/Talk one.${ext}`);
    expect(useNewJobStore.getState()).toMatchObject({
      filePath: `/home/me/Talk one.${ext}`,
      title: "Talk one",
      fileError: null,
    });
  });

  it("refuses other files and says why", () => {
    chooseFile("C:\\Users\\me\\notes.pdf");
    expect(useNewJobStore.getState().filePath).toBeNull();
    expect(useNewJobStore.getState().fileError).toBe("Unsupported format: .pdf");
  });

  it("replaces a chosen link with the file", () => {
    useNewJobStore.setState({ inputMode: "url", url: "https://youtu.be/abc" });
    chooseFile("/a.mp3");
    expect(useNewJobStore.getState()).toMatchObject({ inputMode: "file", url: "" });
  });
});

describe("dropFile", () => {
  it("opens the new recording form with the file", () => {
    dropFile("/a.mp3");
    expect(useAppStore.getState().view).toBe("new");
    expect(useNewJobStore.getState().filePath).toBe("/a.mp3");
  });

  it("is ignored while a recording is being made", () => {
    useNewJobStore.setState({ isRunning: true, filePath: "/first.mp3" });
    dropFile("/second.mp3");
    expect(useAppStore.getState().view).toBe("main");
    expect(useNewJobStore.getState().filePath).toBe("/first.mp3");
  });

  it("waits for an answer when a correction would be lost", () => {
    useAppStore.setState({ view: "text", unsaved: true });
    dropFile("/a.mp3");
    expect(useAppStore.getState().view).toBe("text");
    expect(useNewJobStore.getState().filePath).toBeNull();
    useAppStore.setState({ unsaved: false, leaving: null });
  });
});
