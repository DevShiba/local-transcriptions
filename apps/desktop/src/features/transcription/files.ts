import { useAppStore } from "@/store/app";
import { pickAudioFile } from "./actions";
import { useNewJobStore } from "./store";

const ACCEPTED = new Set(["mp3", "mp4", "wav", "m4a", "ogg", "flac", "webm"]);

export const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** Puts a file on the new-recording form, or says why it cannot be used. */
export function chooseFile(path: string): void {
  const name = fileName(path);
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (!ACCEPTED.has(extension)) {
    useNewJobStore.setState({ fileError: `Unsupported format: .${extension}` });
    return;
  }
  useNewJobStore.setState({
    inputMode: "file",
    filePath: path,
    url: "",
    title: name.replace(/\.[^.]+$/, ""),
    fileError: null,
    runError: null,
  });
}

export async function pickFile(): Promise<void> {
  const path = await pickAudioFile();
  if (path) chooseFile(path);
}

/** A file dropped anywhere in the window opens the form with it. */
export function dropFile(path: string): void {
  if (useNewJobStore.getState().isRunning) return;
  useAppStore.getState().leave(() => {
    chooseFile(path);
    useAppStore.getState().go("new");
  });
}
