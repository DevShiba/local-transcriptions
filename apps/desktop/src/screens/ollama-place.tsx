import { useEffect, useState } from "react";
import { ollamaIsHere } from "@/features/transcription/actions";
import { useSettingsStore } from "@/store/settings";

/** Where the model does its work, in words that end a sentence about it. */
export function OllamaPlace() {
  const url = useSettingsStore((s) => s.ollamaBaseUrl);
  const [here, setHere] = useState(true);

  useEffect(() => {
    ollamaIsHere(url).then(setHere).catch(console.error);
  }, [url]);

  return here ? "on this computer" : "on your Ollama computer";
}
