import { create } from "zustand";
import { type AudioQuality, displayName, type JobMetadata } from "@/lib/types";

export type InputMode = "file" | "url";
export type SpeakerMode = "auto" | "manual";
export type Language = "auto" | "en" | "pt" | "es" | "fr" | "de" | "ja" | "zh";

interface NewJobState {
  inputMode: InputMode;
  filePath: string | null;
  url: string;
  audioQuality: AudioQuality;
  title: string;
  speakerMode: SpeakerMode;
  numSpeakers: number;
  diarize: boolean;
  twoChannel: boolean;
  language: Language;
  whisperModel: string | null;
  isRunning: boolean;
  runError: string | null;
  progress: { stage: string; pct: number } | null;
  /** The key of the landscape waiting for the recording on the form. */
  placeKey: string;
  /** Why the last dropped or picked file was not taken. */
  fileError: string | null;
  /** The recording being made, as it was when it started. */
  running: { title: string; link: boolean; place: string } | null;

  setInputMode: (mode: InputMode) => void;
  setFilePath: (path: string | null) => void;
  setUrl: (url: string) => void;
  setAudioQuality: (q: AudioQuality) => void;
  setTitle: (title: string) => void;
  setSpeakerMode: (mode: SpeakerMode) => void;
  setNumSpeakers: (n: number) => void;
  setDiarize: (v: boolean) => void;
  setTwoChannel: (v: boolean) => void;
  setLanguage: (lang: Language) => void;
  setWhisperModel: (path: string | null) => void;
  setRunning: (v: boolean) => void;
  setRunError: (err: string | null) => void;
  setProgress: (p: { stage: string; pct: number } | null) => void;
  reset: () => void;
  prefillFromJob: (job: JobMetadata) => void;
}

const defaults = {
  inputMode: "file" as InputMode,
  filePath: null,
  url: "",
  audioQuality: "best" as AudioQuality,
  title: "",
  speakerMode: "auto" as SpeakerMode,
  numSpeakers: 2,
  diarize: true,
  twoChannel: false,
  language: "auto" as Language,
  whisperModel: null,
  isRunning: false,
  runError: null,
  progress: null,
  fileError: null,
  running: null,
};

const fresh = () => ({ ...defaults, placeKey: crypto.randomUUID() });

export const useNewJobStore = create<NewJobState>((set) => ({
  ...fresh(),
  setInputMode: (inputMode) => set({ inputMode }),
  setFilePath: (filePath) => set({ filePath }),
  setUrl: (url) => set({ url }),
  setAudioQuality: (audioQuality) => set({ audioQuality }),
  setTitle: (title) => set({ title }),
  setSpeakerMode: (speakerMode) => set({ speakerMode }),
  setNumSpeakers: (numSpeakers) => set({ numSpeakers }),
  setDiarize: (diarize) => set({ diarize }),
  setTwoChannel: (twoChannel) => set({ twoChannel }),
  setLanguage: (language) => set({ language }),
  setWhisperModel: (whisperModel) => set({ whisperModel }),
  setRunning: (isRunning) => set({ isRunning }),
  setRunError: (runError) => set({ runError }),
  setProgress: (progress) => set({ progress }),
  reset: () => set(fresh()),
  prefillFromJob: (job) =>
    set({
      ...fresh(),
      inputMode: "file",
      // Prefer the normalized WAV (already in app data, always accessible after a run).
      // Fall back to the original input path for cases where audio was removed.
      filePath: job.normalized_audio_path ?? job.input_path,
      url: "",
      // The path above may be the app's own copy, whose name says nothing.
      title: displayName(job),
      language: job.language as Language,
      diarize: !!job.speaker_segments_path,
    }),
}));
