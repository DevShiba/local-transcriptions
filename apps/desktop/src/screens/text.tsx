import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { copyText, formatSpeakerLabel, withText } from "@/features/transcription/export-utils";
import { player, usePlayer } from "@/features/transcription/hooks/use-audio-player";
import { useTranscriptEdit } from "@/features/transcription/hooks/use-transcript-edit";
import { paragraphs, phraseAt } from "@/features/transcription/paragraphs";
import { findRanges, highlightText } from "@/features/transcription/transcript-utils";
import { loadTranscript, useTranscripts } from "@/features/transcription/transcripts";
import { translate, useTranslations } from "@/features/transcription/translations";
import { SPOKEN_LANGUAGES } from "@/lib/constants";
import { displayName, formatMs, type JobMetadata, type TranscriptData } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useSettingsStore } from "@/store/settings";
import { Ask } from "./ask";
import { OllamaPlace } from "./ollama-place";
import { PlayButton, Player } from "./player";
import { RecordingMenu } from "./recording-menu";
import { Choice, CloseButton, CopyButton } from "./sheet";
import { Editing } from "./text-edit";
import { TranslateDialog } from "./translate-dialog";
import { about, durationMs, Words } from "./words";

/** For the fonts of the scripts that share characters but not shapes. */
const CODES: Record<string, string> = {
  Arabic: "ar",
  Chinese: "zh",
  Japanese: "ja",
  Korean: "ko",
};

/** The recording's own language by name, or "" when it is not known. */
function spokenIn(code: string | undefined): string {
  return code === "auto" ? "" : (SPOKEN_LANGUAGES.find(([c]) => c === code)?.[1] ?? "");
}

/** Whether the page may glide to what it shows. */
const gliding = (): ScrollBehavior =>
  useSettingsStore.getState().movement === "never" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";

/** Where the reading is: the first phrase in sight and how far down the page it stands. */
function readingPlace() {
  const page = document.getElementById("sheet");
  if (!page?.scrollTop) return null;
  const { top } = page.getBoundingClientRect();
  const phrase = [...page.querySelectorAll<HTMLElement>("[data-i]")].find(
    (p) => p.getBoundingClientRect().bottom > top
  );
  return phrase ? { i: phrase.dataset.i, offset: phrase.getBoundingClientRect().top - top } : null;
}

/** Puts that phrase where it was. */
function readFrom({ i, offset }: NonNullable<ReturnType<typeof readingPlace>>) {
  const page = document.getElementById("sheet");
  const phrase = page?.querySelector(`[data-i="${i}"]`);
  if (!page || !phrase) return;
  page.scrollTop += phrase.getBoundingClientRect().top - page.getBoundingClientRect().top - offset;
}

/** The page of one recording: reading, finding, correcting, translating, copying and saving. */
export function TextPage({ job, onWide }: { job: JobMetadata; onWide: (wide: boolean) => void }) {
  const path = job.transcript_json_path ?? "";
  const data = useTranscripts((s) => s.byPath[path]);
  const unread = useTranscripts((s) => s.errors[path]);
  const editor = useTranscriptEdit(job.transcript_json_path, data ?? null);
  const { isEditing, changed } = editor;
  const leaving = useAppStore((s) => s.leaving);
  const jump = useAppStore((s) => s.jump);
  const running = useTranslations((s) => s.running[job.id]);
  const failed = useTranslations((s) => s.failed[job.id]);

  /** "original", a language, or "both". */
  const [version, setVersion] = useState("original");
  /** The translation last looked at: the one Side by side shows. */
  const [beside, setBeside] = useState("");
  const [word, setWord] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [asking, setAsking] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const seeker = useRef<HTMLInputElement>(null);
  const wantsFocus = useRef(false);
  const place = useRef<ReturnType<typeof readingPlace>>(null);

  const translations = Object.keys(job.translations ?? {});
  const both = version === "both" && translations.length > 0;
  const lang = both
    ? translations.includes(beside)
      ? beside
      : translations[0]
    : translations.includes(version)
      ? version
      : "";
  const translationPath = job.translations?.[lang] ?? "";
  const translation = useTranscripts((s) => s.byPath[translationPath]);
  const translationUnread = useTranscripts((s) => s.errors[translationPath]);
  const translated = data && translation ? withText(data, translation) : null;
  const main = !both && translated ? translated : data;
  const side = both ? translated : null;

  const sound = job.normalized_audio_path;
  const lost = usePlayer((s) => !!sound && s.path === sound && s.hasError);
  const heard = !!sound && !lost && !!data?.segments.length;
  const spoken = usePlayer((s) =>
    data && sound && s.path === sound && (s.isPlaying || s.currentTime > 0)
      ? phraseAt(data.segments, s.currentTime * 1000)
      : -1
  );

  const blocks = main ? paragraphs(main.segments) : [];
  // Matches are counted as they stand on the page: paragraph by paragraph, column by column.
  const firsts = new Map<string, number>();
  let total = 0;
  if (word !== null && main) {
    for (const { ids } of blocks) {
      [main, side].forEach((column, c) => {
        if (!column) return;
        for (const i of ids) {
          firsts.set(`${c}:${i}`, total);
          total += findRanges(column.segments[i].text.trim(), word).length;
        }
      });
    }
  }
  const current = total ? ((at % total) + total) % total : 0;

  useEffect(() => {
    if (translationPath) loadTranscript(translationPath);
  }, [translationPath]);

  useLayoutEffect(() => onWide(both && !isEditing), [both, isEditing, onWide]);

  // Reading and correcting are two pages: the one that comes is opened where the other was.
  // In the next frame, when the page has its new width.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the switch moves the page
  useLayoutEffect(() => {
    const was = place.current;
    place.current = null;
    if (was) requestAnimationFrame(() => readFrom(was));
  }, [isEditing]);

  const keepPlace = () => {
    place.current = readingPlace();
  };
  const save = () => {
    keepPlace();
    return editor.save();
  };
  const cancel = () => {
    keepPlace();
    editor.cancel();
  };

  useEffect(() => {
    useAppStore.setState({ editing: isEditing, unsaved: changed });
    // With nothing left to lose, no move is waiting to be agreed to.
    if (!changed) useAppStore.setState({ leaving: null });
  }, [isEditing, changed]);
  useEffect(
    () => () => useAppStore.setState({ editing: false, unsaved: false, leaving: null }),
    []
  );

  // A translation that arrives while its recording is being read is shown beside the original.
  const was = useRef(running);
  useEffect(() => {
    const before = was.current;
    was.current = running;
    if (!before || running || failed || isEditing) return;
    setBeside(before.to);
    setVersion("both");
  }, [running, failed, isEditing]);

  // A phrase chosen in find: shown with the word marked.
  useEffect(() => {
    if (!jump || !data) return;
    const before = data.segments.slice(0, jump.segment);
    setVersion("original");
    setWord(jump.word);
    setAt(before.reduce((n, s) => n + findRanges(s.text.trim(), jump.word).length, 0));
    useAppStore.setState({ jump: null });
  }, [jump, data]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: these say when the current match moved
  useEffect(() => {
    sheet.current
      ?.querySelector("mark.here")
      ?.scrollIntoView?.({ block: "center", behavior: gliding() });
  }, [word, current, total]);

  useEffect(() => {
    if (wantsFocus.current) seeker.current?.select();
    wantsFocus.current = false;
  });

  // Follows the voice, unless the person is looking for something.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new phrase moves the page
  useEffect(() => {
    const page = sheet.current;
    const phrase = page?.querySelector(`[data-i="${spoken}"]`);
    if (!page || !phrase || word !== null) return;
    const b = phrase.getBoundingClientRect();
    const box = page.getBoundingClientRect();
    if (b.top >= box.top + 30 && b.bottom <= box.bottom - 60) return;
    const top = page.scrollTop + b.top - box.top - page.clientHeight * 0.3;
    page.scrollTo?.({ top, behavior: gliding() });
  }, [spoken]);

  function openFind() {
    if (seeker.current) {
      seeker.current.focus();
      seeker.current.select();
    } else {
      wantsFocus.current = true;
      setWord("");
    }
  }
  const closeFind = () => {
    setWord(null);
    setAt(0);
  };

  function startEditing() {
    keepPlace();
    player.pause();
    closeFind();
    setVersion("original");
    editor.enter();
  }

  // Before the app's own keys: Ctrl+F finds in this text, Escape closes that or the editing first.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector("dialog[open], #menu")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (!isEditing) openFind();
      } else if (e.key === "Escape" && (word !== null || isEditing)) {
        e.preventDefault();
        if (word !== null) closeFind();
        else useAppStore.getState().leave(cancel);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  function playFrom(i: number) {
    if (!data || !heard) return;
    player.seek(data.segments[i].start_ms / 1000);
    if (!usePlayer.getState().isPlaying) player.toggle();
  }

  const name = displayName(job);
  const own = spokenIn(data?.language) || spokenIn(job.language);
  const menu = (
    <RecordingMenu job={job} trigger="tool dots" language={both ? "" : lang} key="more" />
  );

  const phrase = (column: TranscriptData, c: number, i: number) => {
    const text = column.segments[i].text.trim();
    const first = firsts.get(`${c}:${i}`) ?? 0;
    return (
      <Fragment key={i}>
        <span data-i={i} className={i === spoken ? "on" : undefined}>
          {word === null ? text : highlightText(text, word, current - first)}
        </span>{" "}
      </Fragment>
    );
  };

  if (data && isEditing) {
    return (
      <>
        <Editing title={name} data={data} editor={{ ...editor, save, cancel }} />
        {leaving && (
          <Ask
            title="Leave without saving?"
            yes="Leave"
            no="Keep editing"
            danger
            safeFirst
            onYes={() => {
              useAppStore.setState({ unsaved: false, leaving: null });
              cancel();
              leaving();
            }}
            onClose={() => useAppStore.setState({ leaving: null })}
          >
            <p>Your changes to this text are lost.</p>
          </Ask>
        )}
      </>
    );
  }

  return (
    <>
      <header id="bar" data-tauri-drag-region>
        {!data ? (
          menu
        ) : word !== null ? (
          <>
            <input
              id="seeker"
              ref={seeker}
              className="field"
              type="search"
              placeholder="Find in this text"
              aria-label="Find in this text"
              value={word}
              onChange={(e) => {
                setWord(e.target.value);
                setAt(0);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                setAt(current + (e.shiftKey ? -1 : 1));
              }}
            />
            <span id="hits" role="status">
              {word.trim() && (total ? `${current + 1} of ${total}` : "Not found")}
            </span>
            <button
              type="button"
              className="icon"
              aria-label="Previous"
              onClick={() => setAt(current - 1)}
            >
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path className="ln" d="M4 11.500l5-5 5 5" />
              </svg>
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Next"
              onClick={() => setAt(current + 1)}
            >
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path className="ln" d="M4 6.500l5 5 5-5" />
              </svg>
            </button>
            <button type="button" className="icon" aria-label="Stop finding" onClick={closeFind}>
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <path className="ln" d="M4 4l10 10M14 4L4 14" />
              </svg>
            </button>
          </>
        ) : (
          <>
            <button type="button" className="tool" onClick={openFind}>
              Find
            </button>
            <CopyButton
              text={() => {
                const { copyFormat, copyTimestamps } = useSettingsStore.getState();
                return copyText(main ?? data, copyFormat, copyTimestamps);
              }}
            />
            <button type="button" className="tool" onClick={startEditing}>
              Edit
            </button>
            <button
              type="button"
              className="tool"
              disabled={!!running || !data.segments.length}
              onClick={() => setAsking(true)}
            >
              Translate
            </button>
            {menu}
          </>
        )}
      </header>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the times are buttons that play from here */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: one listener for every phrase */}
      <div
        id="sheet"
        ref={sheet}
        tabIndex={-1}
        onClick={(e) => {
          const hit = (e.target as Element).closest<HTMLElement>("[data-i]");
          // Selecting words is not asking to hear them.
          if (hit && !String(getSelection())) playFrom(Number(hit.dataset.i));
        }}
      >
        <h1>
          <Words>{name}</Words>
        </h1>
        <p className="meta">
          {about(job, data)}
          {job.tags.length > 0 && ` In ${job.tags.join(" and ")}.`}
        </p>
        {translations.length > 0 && data && (
          <Choice
            label="Language"
            options={[
              ["original", own || "Original"] as const,
              ...translations.map((l) => [l, l] as const),
              ["both", "Side by side"] as const,
            ]}
            value={both ? "both" : lang || "original"}
            onChange={(v) => {
              setVersion(v);
              if (translations.includes(v)) setBeside(v);
              setAt(0);
            }}
          />
        )}
        {running && (
          <p className="note" id="trnote" role="status">
            Translating into {running.to}. Phrase {running.done} of {running.total}.
          </p>
        )}
        {failed && (
          <p className="note" role="alert">
            {failed}
          </p>
        )}
        {lang && !translation && (
          <p className="note" role="status">
            {translationUnread ?? "Reading the translation…"}
          </p>
        )}
        {!path ? (
          <p className="meta">There is no text for this recording.</p>
        ) : !main ? (
          <p className="meta" role="status">
            {data === null ? unread : "Reading the text…"}
          </p>
        ) : (
          blocks.map(({ from, turn, ids }) => {
            const { speaker, start_ms } = main.segments[from];
            return (
              <section key={from} className={turn && speaker ? "turn" : undefined}>
                {turn && speaker && (
                  <h2>{main.speaker_names?.[speaker] || formatSpeakerLabel(speaker)}</h2>
                )}
                <time>
                  {heard ? (
                    <button
                      type="button"
                      aria-label={`Play from ${formatMs(start_ms)}`}
                      onClick={() => playFrom(from)}
                    >
                      {formatMs(start_ms)}
                    </button>
                  ) : (
                    formatMs(start_ms)
                  )}
                </time>
                <p dir="auto" lang={!both ? CODES[lang] : undefined}>
                  {ids.map((i) => phrase(main, 0, i))}
                </p>
                {side && (
                  <p className="other" dir="auto" lang={CODES[lang]}>
                    {ids.map((i) => phrase(side, 1, i))}
                  </p>
                )}
              </section>
            );
          })
        )}
        {translated && (
          <p className="hint">
            Translated by a model <OllamaPlace />. It can contain mistakes.
          </p>
        )}
      </div>
      <footer id="foot">
        <div className="do">
          {heard && <PlayButton />}
          <CloseButton />
        </div>
        {heard && data ? (
          <Player length={durationMs(data) / 1000} full />
        ) : lost ? (
          <p className="hint" role="alert">
            Audio file not found.
          </p>
        ) : (
          !sound && <p className="hint">The sound was removed, so this text can't be played.</p>
        )}
      </footer>
      {asking && data && (
        <TranslateDialog
          from={own}
          onClose={() => setAsking(false)}
          onTranslate={(to, model) => {
            setVersion("original");
            translate(job.id, to, model, data.segments.length);
          }}
        />
      )}
    </>
  );
}
