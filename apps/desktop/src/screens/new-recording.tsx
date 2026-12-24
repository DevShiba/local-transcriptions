import { useEffect, useState } from "react";
import {
  getPipelineStatus,
  listWhisperModels,
  type PipelineStatus,
  type WhisperModel,
} from "@/features/transcription/actions";
import { fileName, pickFile } from "@/features/transcription/files";
import { runNewJob } from "@/features/transcription/run";
import { type Language, useNewJobStore } from "@/features/transcription/store";
import { SPOKEN_LANGUAGES } from "@/lib/constants";
import type { AudioQuality } from "@/lib/types";
import { useAppStore } from "@/store/app";
import { useSettingsStore } from "@/store/settings";

const QUALITIES: [AudioQuality, string][] = [
  ["best", "Best"],
  ["medium", "Medium, up to 128 kbps"],
  ["low", "Low, the smallest file"],
];

const HOSTS = new Set(["youtube.com", "www.youtube.com", "youtu.be", "m.youtube.com"]);

function isYouTubeUrl(value: string): boolean {
  try {
    return HOSTS.has(new URL(value).hostname);
  } catch {
    return false;
  }
}

export const size = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`);
export const modelName = (name: string) => name.replace(/^ggml-|\.bin$/g, "");

/** What the computer has: the models to choose from and whether the tools are there. */
function usePipeline() {
  const [models, setModels] = useState<WhisperModel[]>([]);
  const [status, setStatus] = useState<PipelineStatus | null>(null);

  useEffect(() => {
    listWhisperModels()
      .then((found) => {
        setModels(found);
        // A choice already made on this form stands.
        if (useNewJobStore.getState().whisperModel !== null) return;
        const setting = useSettingsStore.getState().defaultWhisperModel;
        const preferred =
          found.find((m) => m.path === setting) ??
          found.find((m) => m.active) ??
          found.find((m) => m.recommended) ??
          found[0];
        if (preferred) useNewJobStore.getState().setWhisperModel(preferred.path);
      })
      .catch(console.error);
    getPipelineStatus().then(setStatus).catch(console.error);
  }, []);

  return { models, status };
}

/** The form for a new recording, in the sky. */
export function NewRecording() {
  const form = useNewJobStore();
  const go = useAppStore((s) => s.go);
  const { models, status } = usePipeline();

  const link = form.inputMode === "url";
  const chosen = link ? form.url : form.filePath;
  // Telling voices apart needs a Python environment the Windows installer does not ship.
  const canTellApart = !status || status.diarizationPythonOk;
  const ready = !status || (status.whisperCliOk && status.activeModelOk);

  const warning = status && !ready && (
    <p className="meta" role="alert">
      {!status.whisperCliOk && "whisper-cli was not found: build it and set WHISPER_CLI in .env. "}
      {!status.activeModelOk && "No Whisper model was found: set WHISPER_MODEL in .env. "}
      <button type="button" className="plain" onClick={() => go("settings")}>
        Open Settings
      </button>
    </p>
  );
  const problem = (form.fileError || form.runError) && (
    <p className="meta reason" role="alert">
      {form.fileError ?? form.runError}
    </p>
  );

  if (!chosen) {
    return (
      <>
        <h1>New recording</h1>
        <p className="meta">Drop a sound or video file anywhere in the window.</p>
        {warning}
        {problem}
        <div className="do">
          <button type="button" className="pill" onClick={() => pickFile().catch(console.error)}>
            Choose a file
          </button>
        </div>
        <LinkField />
      </>
    );
  }

  const stereo = !link && form.twoChannel;
  const apart = !stereo && form.diarize && canTellApart;
  const voices = stereo
    ? "stereo"
    : !apart
      ? "one"
      : form.speakerMode === "manual"
        ? "exact"
        : "apart";
  const chooseVoices = (value: string) =>
    useNewJobStore.setState({
      twoChannel: value === "stereo",
      diarize: value === "apart" || value === "exact",
      speakerMode: value === "exact" ? "manual" : "auto",
    });

  return (
    <>
      <input
        id="name"
        value={form.title}
        onChange={(e) => form.setTitle(e.target.value)}
        placeholder={link ? "Name of the video" : "Name"}
        aria-label="Name"
        maxLength={120}
      />
      <p className="meta">
        From {link ? chosen : fileName(chosen)}.{" "}
        <button
          type="button"
          className="plain"
          onClick={() =>
            useNewJobStore.setState({
              filePath: null,
              url: "",
              title: "",
              fileError: null,
              runError: null,
            })
          }
        >
          Choose something else
        </button>
      </p>
      {warning}
      <div className="rows">
        <label>
          <span>Language</span>
          <select
            value={form.language}
            onChange={(e) => form.setLanguage(e.target.value as Language)}
          >
            {SPOKEN_LANGUAGES.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Voices</span>
          <select value={voices} onChange={(e) => chooseVoices(e.target.value)}>
            <option value="one">Don't tell them apart</option>
            <option value="apart" disabled={!canTellApart}>
              Tell them apart
            </option>
            <option value="exact" disabled={!canTellApart}>
              Tell apart exactly
            </option>
            {!link && <option value="stereo">One in each stereo side</option>}
          </select>
          {voices === "exact" && (
            <input
              type="number"
              min={1}
              max={20}
              value={form.numSpeakers}
              aria-label="How many voices"
              onChange={(e) =>
                form.setNumSpeakers(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
              }
            />
          )}
        </label>
        {!canTellApart && (
          <p className="meta">
            Telling voices apart is unavailable: no Python diarization environment was found.
          </p>
        )}
        {models.length > 0 && (
          <label>
            <span>Model</span>
            <select
              value={form.whisperModel ?? ""}
              onChange={(e) => form.setWhisperModel(e.target.value)}
            >
              {models.map((m) => (
                <option key={m.path} value={m.path}>
                  {modelName(m.name)}, {size(m.sizeMb)}
                  {m.recommended ? ", recommended" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {link && (
          <label>
            <span>Sound</span>
            <select
              value={form.audioQuality}
              onChange={(e) => form.setAudioQuality(e.target.value as AudioQuality)}
            >
              {QUALITIES.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {problem}
      <div className="do">
        <button
          type="button"
          className="pill"
          disabled={!ready}
          onClick={() => runNewJob(canTellApart)}
        >
          Start
        </button>
        <button
          type="button"
          className="pill line"
          onClick={() => {
            form.reset();
            go("main");
          }}
        >
          Cancel
        </button>
      </div>
    </>
  );
}

/** A pasted link is taken at once; a typed one when Enter says it is complete. */
function LinkField() {
  const [text, setText] = useState("");
  const valid = isYouTubeUrl(text);
  const take = (url: string) =>
    useNewJobStore.setState({ inputMode: "url", url, title: "", fileError: null, runError: null });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) take(text);
      }}
    >
      <label className="link">
        <span>Or paste a YouTube link</span>
        <input
          className="field"
          type="url"
          value={text}
          placeholder="https://www.youtube.com/watch?v="
          spellCheck={false}
          onChange={(e) => {
            const value = e.target.value.trim();
            setText(value);
            const pasted = (e.nativeEvent as InputEvent).inputType === "insertFromPaste";
            if (pasted && isYouTubeUrl(value)) take(value);
          }}
        />
      </label>
      <p className="meta" role="status">
        {valid
          ? "Press Enter to use this link."
          : text.length > 11 && "That is not a YouTube link."}
      </p>
    </form>
  );
}
