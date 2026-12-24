import { useEffect, useState } from "react";
import { saveTextFile } from "@/features/transcription/actions";
import {
  EXPORT_FORMATS,
  type ExportFormat,
  exportName,
  formatTranscript,
  hasTimeChoice,
  withText,
} from "@/features/transcription/export-utils";
import { loadTranscript, useTranscripts } from "@/features/transcription/transcripts";
import { displayName, type JobMetadata, type TranscriptData } from "@/lib/types";
import { tauriError } from "@/lib/utils";
import { Ask } from "./ask";

interface SaveDialogProps {
  job: JobMetadata;
  data: TranscriptData;
  /** The translation on screen, offered first; "" for the recording's own language. */
  language?: string;
  onClose: () => void;
}

/** Save as a file: the format, the language, what goes in it, and how it will look. */
export function SaveDialog({ job, data, language = "", onClose }: SaveDialogProps) {
  const [format, setFormat] = useState<ExportFormat>("txt");
  const [lang, setLang] = useState(language);
  const [times, setTimes] = useState(true);
  const [voices, setVoices] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const translations = job.translations ?? {};
  const path = translations[lang];
  const translation = useTranscripts((s) => s.byPath[path ?? ""]);
  const unread = useTranscripts((s) => s.errors[path ?? ""]);
  useEffect(() => {
    if (path) loadTranscript(path);
  }, [path]);

  const chosen = !lang ? data : translation ? withText(data, translation) : null;
  const spoken = data.segments.some((s) => s.speaker);
  const opts = { timestamps: times, speakers: voices && spoken };
  const name = exportName(displayName(job), lang, format);
  const kind = EXPORT_FORMATS.find((f) => f.value === format)?.label ?? "Text";

  async function save() {
    if (!chosen) return false;
    setError("");
    setSaving(true);
    try {
      await saveTextFile({
        content: formatTranscript(format, chosen, opts),
        suggestedName: name,
        filterName: kind,
        filterExt: format,
      });
    } catch (e) {
      setError(tauriError(e, "It could not be saved. Try again."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  const preview = chosen
    ? formatTranscript(format, { ...chosen, segments: chosen.segments.slice(0, 3) }, opts)
        .split("\n")
        .slice(0, 7)
        .join("\n")
    : (lang && unread) || "Reading the translation…";

  return (
    <Ask
      title="Save as a file"
      yes="Save"
      blocked={!chosen || saving}
      onYes={save}
      onClose={onClose}
    >
      <div className="kinds">
        {EXPORT_FORMATS.map((f) => (
          <label key={f.value}>
            <input
              type="radio"
              name="format"
              checked={format === f.value}
              onChange={() => setFormat(f.value)}
            />
            <span>
              <b>{f.label}</b>
              {f.description}
            </span>
          </label>
        ))}
      </div>
      {Object.keys(translations).length > 0 && (
        <div className="rows">
          <label>
            <span>Language</span>
            <select value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="">Original</option>
              {Object.keys(translations).map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="picks">
        <label hidden={!hasTimeChoice(format)}>
          <input type="checkbox" checked={times} onChange={(e) => setTimes(e.target.checked)} />
          <span>With times</span>
        </label>
        {spoken && (
          <label>
            <input type="checkbox" checked={voices} onChange={(e) => setVoices(e.target.checked)} />
            <span>With names</span>
          </label>
        )}
      </div>
      <pre role="img" aria-label="How it will look">
        {preview}
      </pre>
      <p id="fname">{name}</p>
      {error && (
        <p className="note" role="alert">
          {error}
        </p>
      )}
    </Ask>
  );
}
