import { useEffect, useState } from "react";
import type { JobMetadata, TranscriptData } from "@/lib/types";
import { tauriError } from "@/lib/utils";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { listOllamaModels, readTranscript, translateTranscript } from "../actions";

export const TRANSLATION_LANGUAGES = [
  "Arabic",
  "Chinese",
  "Dutch",
  "English",
  "French",
  "German",
  "Hindi",
  "Italian",
  "Japanese",
  "Korean",
  "Polish",
  "Portuguese",
  "Russian",
  "Spanish",
  "Turkish",
] as const;

interface UseTranslationResult {
  viewMode: string;
  setViewMode: (mode: string) => void;
  activeTranslation: TranscriptData | null;
  translationCache: Record<string, TranscriptData>;
  isTranslating: boolean;
  translationError: string | null;
  isPickerOpen: boolean;
  setIsPickerOpen: (open: boolean) => void;
  selectedLanguage: string;
  setSelectedLanguage: (lang: string) => void;
  ollamaModels: string[] | null;
  selectedModel: string;
  setSelectedModel: (model: string) => void;
  translate: () => Promise<void>;
}

export function useTranslation(job: JobMetadata): UseTranslationResult {
  const [viewMode, setViewMode] = useState("original");
  const [translationCache, setTranslationCache] = useState<Record<string, TranscriptData>>({});
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState<string>("Spanish");
  const [ollamaModels, setOllamaModels] = useState<string[] | null>(null);
  const [selectedModel, setSelectedModel] = useState("");

  const setJobTranslation = useJobsStore((s) => s.setJobTranslation);
  const defaultOllamaModel = useSettingsStore((s) => s.defaultOllamaModel);
  const ollamaBaseUrl = useSettingsStore((s) => s.ollamaBaseUrl);

  // Reset all translation state when the job changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: job.id is the trigger; body only calls stable setters
  useEffect(() => {
    setViewMode("original");
    setTranslationCache({});
    setTranslationError(null);
    setIsTranslating(false);
    setIsPickerOpen(false);
  }, [job.id]);

  // Lazy-load a translation when the user switches to a language that isn't cached yet.
  // biome-ignore lint/correctness/useExhaustiveDependencies: translationCache omitted — adding it would cause an infinite loop since setTranslationCache is called inside this effect
  useEffect(() => {
    if (viewMode === "original") return;
    if (translationCache[viewMode] !== undefined) return;

    const path = job.translations?.[viewMode];
    if (!path) return;

    readTranscript(path)
      .then((td) => setTranslationCache((prev) => ({ ...prev, [viewMode]: td })))
      .catch(() => {});
  }, [viewMode, job.translations]);

  // Lazy-load Ollama models the first time the picker opens.
  useEffect(() => {
    if (!isPickerOpen || ollamaModels !== null) return;
    listOllamaModels(ollamaBaseUrl)
      .then((models) => {
        setOllamaModels(models);
        if (!selectedModel && models.length > 0) {
          const preferred =
            defaultOllamaModel && models.includes(defaultOllamaModel)
              ? defaultOllamaModel
              : models[0];
          setSelectedModel(preferred);
        }
      })
      .catch(() => setOllamaModels([]));
  }, [isPickerOpen, ollamaModels, selectedModel, defaultOllamaModel, ollamaBaseUrl]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: endpoint changes intentionally invalidate cached model list
  useEffect(() => {
    setOllamaModels(null);
  }, [ollamaBaseUrl]);

  async function translate() {
    if (!selectedModel) return;
    const lang = selectedLanguage;

    setIsTranslating(true);
    setTranslationError(null);
    setTranslationCache((prev) => {
      const next = { ...prev };
      delete next[lang];
      return next;
    });
    setViewMode(lang);
    setIsPickerOpen(false);

    try {
      const result = await translateTranscript({
        jobId: job.id,
        targetLanguage: lang,
        model: selectedModel,
        ollamaBaseUrl,
      });
      const translated = await readTranscript(result.path);
      setTranslationCache((prev) => ({ ...prev, [lang]: translated }));
      setJobTranslation(job.id, result.language, result.path);
    } catch (e) {
      setTranslationError(tauriError(e, "Translation failed. Is Ollama running?"));
      setViewMode("original");
    } finally {
      setIsTranslating(false);
    }
  }

  const activeTranslation = viewMode !== "original" ? (translationCache[viewMode] ?? null) : null;

  return {
    viewMode,
    setViewMode,
    activeTranslation,
    translationCache,
    isTranslating,
    translationError,
    isPickerOpen,
    setIsPickerOpen,
    selectedLanguage,
    setSelectedLanguage,
    ollamaModels,
    selectedModel,
    setSelectedModel,
    translate,
  };
}
