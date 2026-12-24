export const DEFAULT_OLLAMA_MODEL = "qwen2.5:7b";

/** What a recording can be said to be in: the code whisper takes, and its name. */
export const SPOKEN_LANGUAGES = [
  ["auto", "Find out by itself"],
  ["en", "English"],
  ["pt", "Portuguese"],
  ["es", "Spanish"],
  ["fr", "French"],
  ["de", "German"],
  ["ja", "Japanese"],
  ["zh", "Chinese"],
] as const;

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
];

export const SUMMARY_LANGUAGES = [
  "English",
  "Portuguese",
  "Spanish",
  "French",
  "German",
  "Japanese",
  "Chinese",
  "Italian",
  "Russian",
  "Arabic",
] as const;
