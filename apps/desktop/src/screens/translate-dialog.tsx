import { useEffect, useState } from "react";
import { listOllamaModels } from "@/features/transcription/actions";
import { TRANSLATION_LANGUAGES } from "@/lib/constants";
import { useSettingsStore } from "@/store/settings";
import { Ask } from "./ask";
import { OllamaPlace } from "./ollama-place";

interface TranslateDialogProps {
  /** The recording's own language, which there is no translating into. */
  from: string;
  onTranslate: (language: string, model: string) => void;
  onClose: () => void;
}

export function TranslateDialog({ from, onTranslate, onClose }: TranslateDialogProps) {
  const url = useSettingsStore((s) => s.ollamaBaseUrl);
  const preferred = useSettingsStore((s) => s.defaultOllamaModel);
  const [models, setModels] = useState<string[] | null>(null);
  const [chosen, setModel] = useState("");
  const [into, setInto] = useState(from === "English" ? "Portuguese" : "English");

  useEffect(() => {
    listOllamaModels(url)
      .then(setModels)
      .catch(() => setModels([]));
  }, [url]);

  const fallback = models?.find((m) => m === preferred) ?? models?.[0] ?? "";
  const model = chosen || fallback;

  return (
    <Ask
      title="Translate"
      yes="Translate"
      blocked={!model}
      onYes={() => onTranslate(into, model)}
      onClose={onClose}
    >
      <div className="rows">
        <label>
          <span>Into</span>
          <select value={into} onChange={(e) => setInto(e.target.value)}>
            {TRANSLATION_LANGUAGES.filter((l) => l !== from).map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        {!!models?.length && (
          <label>
            <span>With</span>
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {models === null && <p role="status">Looking for models…</p>}
      {models?.length === 0 && (
        <p role="alert">Ollama is not reachable, or it has no models yet.</p>
      )}
      <p>
        It is done <OllamaPlace />. Nothing is sent to the cloud.
      </p>
    </Ask>
  );
}
