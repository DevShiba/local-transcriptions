import { Fragment, useState } from "react";
import { formatSpeakerLabel } from "@/features/transcription/export-utils";
import type { useTranscriptEdit } from "@/features/transcription/hooks/use-transcript-edit";
import { paragraphs } from "@/features/transcription/paragraphs";
import { formatMs, type TranscriptData } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { Words } from "./words";

interface EditingProps {
  title: string;
  /** The text as it is on disk: the fields start from it and nothing rewrites them. */
  data: TranscriptData;
  editor: ReturnType<typeof useTranscriptEdit>;
}

/** Pasted words arrive as plain text on one line. */
function pastePlain(e: React.ClipboardEvent) {
  e.preventDefault();
  const text = e.clipboardData.getData("text/plain").replace(/\s+/g, " ");
  document.execCommand("insertText", false, text);
}

/** Correcting: the same text, typed over in place. Names are changed once for the whole text. */
export function Editing({ title, data, editor }: EditingProps) {
  const [focused, setFocused] = useState<number | null>(null);
  const { edit } = editor;
  if (!edit) return null;

  const voices = [...new Set(data.segments.flatMap((s) => (s.speaker ? [s.speaker] : [])))].sort();
  const nameOf = (voice: string) => edit.names[voice]?.trim() || formatSpeakerLabel(voice);
  const said = focused === null ? null : edit.segments[focused]?.speaker;

  return (
    <>
      <header id="bar" data-tauri-drag-region>
        <strong>Editing</strong>
        <button type="button" className="pill" disabled={editor.isSaving} onClick={editor.save}>
          Save
        </button>
        <button
          type="button"
          className="pill line"
          disabled={editor.isSaving}
          onClick={() => useAppStore.getState().leave(editor.cancel)}
        >
          Cancel
        </button>
      </header>
      <div id="sheet" tabIndex={-1}>
        <h1>
          <Words>{title}</Words>
        </h1>
        {editor.saveError && (
          <p className="note" role="alert">
            {editor.saveError}
          </p>
        )}
        {voices.length > 0 && (
          <div className="names">
            {voices.map((voice) => (
              <label key={voice}>
                <span>{formatSpeakerLabel(voice)}</span>
                <input
                  className="field"
                  maxLength={60}
                  value={edit.names[voice] ?? formatSpeakerLabel(voice)}
                  onChange={(e) => editor.renameVoice(voice, e.target.value)}
                />
              </label>
            ))}
          </div>
        )}
        {paragraphs(data.segments).map(({ from, turn, ids }) => {
          const { speaker, start_ms } = data.segments[from];
          return (
            <section key={from} className={turn && speaker ? "turn" : undefined}>
              {turn && speaker && <h2>{nameOf(speaker)}</h2>}
              <time>{formatMs(start_ms)}</time>
              <p dir="auto">
                {ids.map((i) => (
                  <Fragment key={i}>
                    {/* biome-ignore lint/a11y/useSemanticElements: typed over in the running text */}
                    <span
                      data-i={i}
                      role="textbox"
                      tabIndex={0}
                      aria-label="Phrase"
                      contentEditable="plaintext-only"
                      suppressContentEditableWarning
                      spellCheck
                      onFocus={() => setFocused(i)}
                      onInput={(e) =>
                        editor.changeSegmentText(i, e.currentTarget.textContent ?? "")
                      }
                      onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                      onPaste={pastePlain}
                    >
                      {data.segments[i].text.trim()}
                    </span>{" "}
                  </Fragment>
                ))}
              </p>
            </section>
          );
        })}
      </div>
      <footer id="foot">
        <div className="hint" id="which">
          {focused === null ? (
            "Click a phrase to change it."
          ) : (
            <>
              <span>At {formatMs(data.segments[focused].start_ms)}</span>
              {voices.length > 0 ? (
                <label>
                  Said by{" "}
                  <select
                    value={said ?? ""}
                    onChange={(e) => editor.changeSegmentSpeaker(focused, e.target.value || null)}
                  >
                    {!said && <option value="">Not known</option>}
                    {voices.map((voice) => (
                      <option key={voice} value={voice}>
                        {nameOf(voice)}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <span>Type to change this phrase.</span>
              )}
            </>
          )}
        </div>
      </footer>
    </>
  );
}
