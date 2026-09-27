import { create } from "zustand";
import { persistSetting } from "@/lib/native-settings";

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
  sidebarWidth: number;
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
  setSidebarWidth: (width: number) => void;
}

const defaults: PersistedSettings = {
  copyFormat: "text",
  copyTimestamps: false,
  theme: "system",
  defaultWhisperModel: null,
  defaultOllamaModel: null,
  ollamaBaseUrl: "",
  diarizationModel: "pyannote/speaker-diarization-3.1",
  sidebarWidth: 224,
};

export const useSettingsStore = create<SettingsState>()((set) => ({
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
  setSidebarWidth: (sidebarWidth) => {
    set({ sidebarWidth });
    void persistSetting("sidebarWidth", sidebarWidth);
  },
}));
