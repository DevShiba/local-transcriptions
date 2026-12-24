import { create } from "zustand";
import { persistSetting } from "@/lib/native-settings";
import type { Movement } from "@/scenery/scenery";

export type CopyFormat = "text" | "json";
export type Theme = "light" | "dark" | "system";

export interface PersistedSettings {
  copyFormat: CopyFormat;
  copyTimestamps: boolean;
  theme: Theme;
  defaultWhisperModel: string | null;
  defaultOllamaModel: string | null;
  ollamaBaseUrl: string;
  diarizationModel: string;
  movement: Movement;
  /** Job id to the key its landscape was made from. */
  places: Record<string, string>;
}

interface SettingsState extends PersistedSettings {
  hydrate: (settings: Partial<PersistedSettings>) => void;
  setCopyFormat: (format: CopyFormat) => void;
  setCopyTimestamps: (include: boolean) => void;
  setTheme: (theme: Theme) => void;
  setDefaultWhisperModel: (path: string | null) => void;
  setDefaultOllamaModel: (model: string | null) => void;
  setOllamaBaseUrl: (url: string) => void;
  setDiarizationModel: (model: string) => void;
  setMovement: (movement: Movement) => void;
  setPlace: (jobId: string, key: string) => void;
  forgetPlace: (jobId: string) => void;
  forgetAllPlaces: () => void;
}

const defaults: PersistedSettings = {
  copyFormat: "text",
  copyTimestamps: false,
  theme: "system",
  defaultWhisperModel: null,
  defaultOllamaModel: null,
  ollamaBaseUrl: "",
  diarizationModel: "pyannote/speaker-diarization-3.1",
  movement: "always",
  places: {},
};

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  ...defaults,
  hydrate: (settings) => set(settings),
  setCopyFormat: (copyFormat) => {
    set({ copyFormat });
    void persistSetting("copyFormat", copyFormat);
  },
  setCopyTimestamps: (copyTimestamps) => {
    set({ copyTimestamps });
    void persistSetting("copyTimestamps", copyTimestamps);
  },
  setTheme: (theme) => {
    set({ theme });
    void persistSetting("theme", theme);
  },
  setDefaultWhisperModel: (defaultWhisperModel) => {
    set({ defaultWhisperModel });
    void persistSetting("defaultWhisperModel", defaultWhisperModel);
  },
  setDefaultOllamaModel: (defaultOllamaModel) => {
    set({ defaultOllamaModel });
    void persistSetting("defaultOllamaModel", defaultOllamaModel);
  },
  setOllamaBaseUrl: (ollamaBaseUrl) => {
    set({ ollamaBaseUrl });
    void persistSetting("ollamaBaseUrl", ollamaBaseUrl);
  },
  setDiarizationModel: (diarizationModel) => {
    set({ diarizationModel });
    void persistSetting("diarizationModel", diarizationModel);
  },
  setMovement: (movement) => {
    set({ movement });
    void persistSetting("movement", movement);
  },
  setPlace: (jobId, key) => {
    const places = { ...get().places, [jobId]: key };
    set({ places });
    void persistSetting("places", places);
  },
  forgetPlace: (jobId) => {
    const { [jobId]: _, ...places } = get().places;
    set({ places });
    void persistSetting("places", places);
  },
  forgetAllPlaces: () => {
    set({ places: {} });
    void persistSetting("places", {});
  },
}));
