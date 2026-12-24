import { useState } from "react";
import type { TranscriptData, TranscriptSegment } from "@/lib/types";
import { tauriError } from "@/lib/utils";
import { saveTranscript } from "../actions";
import { formatSpeakerLabel } from "../export-utils";
import { putTranscript } from "../transcripts";

interface Edit {
  segments: TranscriptSegment[];
  /** Voice key to the name typed for it. */
  names: Record<string, string>;
}

/** The text as it would be saved. */
function corrected(data: TranscriptData, edit: Edit): TranscriptData {
  const names = { ...data.speaker_names };
  for (const [voice, typed] of Object.entries(edit.names)) {
    const name = typed.trim();
    if (name && name !== formatSpeakerLabel(voice)) names[voice] = name;
    else delete names[voice];
  }
  return {
    ...data,
    speaker_names: Object.keys(names).length > 0 ? names : undefined,
    segments: data.segments.map((was, i) => {
      const now = edit.segments[i];
      const text = now.text.trim();
      // A phrase left as it was, or emptied, keeps its words to the letter.
      return { ...now, text: !text || text === was.text.trim() ? was.text : text };
    }),
  };
}

function differs(a: TranscriptData, b: TranscriptData): boolean {
  return (
    JSON.stringify(a.speaker_names ?? {}) !== JSON.stringify(b.speaker_names ?? {}) ||
    a.segments.some((s, i) => s.text !== b.segments[i].text || s.speaker !== b.segments[i].speaker)
  );
}

export function useTranscriptEdit(path: string | undefined, data: TranscriptData | null) {
  const [edit, setEdit] = useState<Edit | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [saveError, setError] = useState<string | null>(null);

  const changeSegment = (index: number, change: Partial<TranscriptSegment>) =>
    setEdit(
      (e) =>
        e && { ...e, segments: e.segments.map((s, i) => (i === index ? { ...s, ...change } : s)) }
    );

  function enter() {
    if (!data) return;
    setError(null);
    setEdit({ segments: data.segments, names: { ...data.speaker_names } });
  }

  async function save() {
    if (!edit || !data || !path || isSaving) return;
    const toSave = corrected(data, edit);
    setSaving(true);
    setError(null);
    try {
      await saveTranscript(path, toSave);
      putTranscript(path, toSave);
      setEdit(null);
    } catch (e) {
      setError(tauriError(e, "Failed to save. Try again."));
    } finally {
      setSaving(false);
    }
  }

  return {
    edit,
    isEditing: !!edit,
    changed: !!edit && !!data && differs(corrected(data, edit), data),
    isSaving,
    saveError,
    enter,
    cancel: () => setEdit(null),
    save,
    changeSegmentText: (index: number, text: string) => changeSegment(index, { text }),
    changeSegmentSpeaker: (index: number, speaker: string | null) =>
      changeSegment(index, { speaker }),
    renameVoice: (voice: string, name: string) =>
      setEdit((e) => e && { ...e, names: { ...e.names, [voice]: name } }),
  };
}
