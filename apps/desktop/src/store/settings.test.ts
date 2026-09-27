import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "./settings";

// native-settings performs IPC calls; stub it out for unit tests.
vi.mock("@/lib/native-settings", () => ({
  persistSetting: vi.fn().mockResolvedValue(undefined),
}));

const defaults = {
  copyFormat: "text" as const,
  copyTimestamps: false,
  theme: "system" as const,
  defaultWhisperModel: null,
  defaultOllamaModel: null,
  ollamaBaseUrl: "",
  diarizationModel: "pyannote/speaker-diarization-3.1",
  sidebarWidth: 224,
};

beforeEach(() => {
  useSettingsStore.setState(defaults);
});

describe("default values", () => {
  it("has all expected defaults after reset", () => {
    const s = useSettingsStore.getState();
    expect(s.copyFormat).toBe("text");
    expect(s.copyTimestamps).toBe(false);
    expect(s.theme).toBe("system");
    expect(s.defaultWhisperModel).toBeNull();
    expect(s.defaultOllamaModel).toBeNull();
    expect(s.ollamaBaseUrl).toBe("");
    expect(s.diarizationModel).toBe("pyannote/speaker-diarization-3.1");
    expect(s.sidebarWidth).toBe(224);
  });
});

describe("hydrate", () => {
  it("applies a partial settings object", () => {
    useSettingsStore.getState().hydrate({ theme: "dark", sidebarWidth: 280 });
    const s = useSettingsStore.getState();
    expect(s.theme).toBe("dark");
    expect(s.sidebarWidth).toBe(280);
    expect(s.copyFormat).toBe("text");
  });

  it("does not overwrite fields absent from the patch", () => {
    useSettingsStore.getState().hydrate({ copyFormat: "json" });
    expect(useSettingsStore.getState().theme).toBe("system");
  });
});

describe("setCopyFormat", () => {
  it("updates copyFormat", () => {
    useSettingsStore.getState().setCopyFormat("json");
    expect(useSettingsStore.getState().copyFormat).toBe("json");
  });
  it("does not affect other fields", () => {
    useSettingsStore.getState().setCopyFormat("json");
    expect(useSettingsStore.getState().copyTimestamps).toBe(false);
  });
});

describe("setCopyTimestamps", () => {
  it("enables the flag", () => {
    useSettingsStore.getState().setCopyTimestamps(true);
    expect(useSettingsStore.getState().copyTimestamps).toBe(true);
  });
  it("disables the flag", () => {
    useSettingsStore.getState().setCopyTimestamps(true);
    useSettingsStore.getState().setCopyTimestamps(false);
    expect(useSettingsStore.getState().copyTimestamps).toBe(false);
  });
});

describe("setTheme", () => {
  it("updates theme to dark", () => {
    useSettingsStore.getState().setTheme("dark");
    expect(useSettingsStore.getState().theme).toBe("dark");
  });
  it("updates theme to light", () => {
    useSettingsStore.getState().setTheme("light");
    expect(useSettingsStore.getState().theme).toBe("light");
  });
});

describe("setDefaultWhisperModel", () => {
  it("stores a model path", () => {
    useSettingsStore.getState().setDefaultWhisperModel("/models/base");
    expect(useSettingsStore.getState().defaultWhisperModel).toBe("/models/base");
  });
  it("accepts null to clear the model", () => {
    useSettingsStore.getState().setDefaultWhisperModel("/models/base");
    useSettingsStore.getState().setDefaultWhisperModel(null);
    expect(useSettingsStore.getState().defaultWhisperModel).toBeNull();
  });
});

describe("setDiarizationModel", () => {
  it("updates the diarization model string", () => {
    useSettingsStore.getState().setDiarizationModel("custom/model-v2");
    expect(useSettingsStore.getState().diarizationModel).toBe("custom/model-v2");
  });
});

describe("setOllamaBaseUrl", () => {
  it("updates the local Ollama endpoint", () => {
    useSettingsStore.getState().setOllamaBaseUrl("http://127.0.0.1:11434");
    expect(useSettingsStore.getState().ollamaBaseUrl).toBe("http://127.0.0.1:11434");
  });
});

describe("setSidebarWidth", () => {
  it("updates the sidebar width", () => {
    useSettingsStore.getState().setSidebarWidth(260);
    expect(useSettingsStore.getState().sidebarWidth).toBe(260);
  });
  it("does not affect other fields", () => {
    useSettingsStore.getState().setSidebarWidth(300);
    expect(useSettingsStore.getState().theme).toBe("system");
  });
});
