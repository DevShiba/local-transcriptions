import { Globe, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { TRANSLATION_LANGUAGES } from "../hooks/use-translation";

interface TranslatePickerBarProps {
  selectedLanguage: string;
  onLanguageChange: (lang: string) => void;
  ollamaModels: string[] | null;
  selectedModel: string;
  onModelChange: (model: string) => void;
  isTranslating: boolean;
  onTranslate: () => void;
  onClose: () => void;
}

export function TranslatePickerBar({
  selectedLanguage,
  onLanguageChange,
  ollamaModels,
  selectedModel,
  onModelChange,
  isTranslating,
  onTranslate,
  onClose,
}: TranslatePickerBarProps) {
  return (
    <div className="flex items-center gap-2 border-b bg-muted/10 px-6 py-2">
      <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <NativeSelect
        size="sm"
        value={selectedLanguage}
        onChange={(e) => onLanguageChange(e.target.value)}
      >
        {TRANSLATION_LANGUAGES.map((lang) => (
          <NativeSelectOption key={lang} value={lang}>
            {lang}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {ollamaModels === null ? (
        <span className="text-xs text-muted-foreground">Loading models…</span>
      ) : ollamaModels.length === 0 ? (
        <span className="text-xs text-destructive">Ollama unavailable</span>
      ) : (
        <NativeSelect
          size="sm"
          value={selectedModel}
          onChange={(e) => onModelChange(e.target.value)}
          className="max-w-[200px]"
        >
          {ollamaModels.map((m) => (
            <NativeSelectOption key={m} value={m}>
              {m}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      <Button
        size="sm"
        className="h-6 px-3 text-xs"
        onClick={onTranslate}
        disabled={
          isTranslating || ollamaModels === null || ollamaModels.length === 0 || !selectedModel
        }
      >
        Translate
      </Button>
      <button
        type="button"
        onClick={onClose}
        className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Close translate picker"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
