import { create } from "zustand";
import type { AudioQuality, JobMetadata } from "@/lib/types";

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
};

export const useNewJobStore = create<NewJobState>((set) => ({
  ...defaults,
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
  reset: () => set(defaults),
  prefillFromJob: (job) =>
    set({
      inputMode: "file",
      // Prefer the normalized WAV (already in app data, always accessible after a run).
      // Fall back to the original input path for cases where audio was removed.
      filePath: job.normalized_audio_path ?? job.input_path,
      url: "",
      title: job.title ?? "",
      language: job.language as Language,
      diarize: !!job.speaker_segments_path,
      speakerMode: "auto" as SpeakerMode,
      numSpeakers: 2,
      twoChannel: false,
      whisperModel: null, // let the settings default take over on mount
      isRunning: false,
      runError: null,
      progress: null,
    }),
}));
