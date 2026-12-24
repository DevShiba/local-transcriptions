import { useEffect, useState } from "react";
import { HfTokenField } from "@/features/settings/components/hf-token-field";
import {
  getPipelineStatus,
  listOllamaModels,
  listWhisperModels,
  type PipelineStatus,
  type WhisperModel,
} from "@/features/transcription/actions";
import { copyText } from "@/features/transcription/export-utils";
import type { TranscriptData } from "@/lib/types";
import type { Movement } from "@/scenery/scenery";
import { type CopyFormat, type Theme, useSettingsStore } from "@/store/settings";
import { modelName, size } from "./new-recording";
import { Choice, CloseButton } from "./sheet";

const PAGES: [Theme, string][] = [
  ["system", "Like the sky"],
  ["light", "Light"],
  ["dark", "Dark"],
];
const MOVEMENTS: [Movement, string][] = [
  ["always", "Always"],
  ["busy", "When busy"],
  ["never", "Never"],
];
const FORMATS: [CopyFormat, string][] = [
  ["text", "Plain text"],
  ["json", "Data (JSON)"],
];
const YES_NO: [boolean, string][] = [
  [true, "Yes"],
  [false, "No"],
];

/** Invented lines, to show what Copy will give. */
const SAMPLE: TranscriptData = {
  schema_version: 1,
  job_id: "",
  language: "en",
  input_path: "",
  speaker_names: { SPEAKER_00: "John", SPEAKER_01: "Jane" },
  segments: [
    { start_ms: 3000, end_ms: 6000, text: "Hey, how's it going?", speaker: "SPEAKER_00" },
    { start_ms: 7000, end_ms: 9000, text: "Pretty good, thanks.", speaker: "SPEAKER_01" },
    { start_ms: 11000, end_ms: 13000, text: "Glad to hear it.", speaker: "SPEAKER_00" },
  ],
};

/** What the computer has, looked at again on request. */
function useComputer() {
  const [status, setStatus] = useState<PipelineStatus | null>(null);
  const [whisper, setWhisper] = useState<WhisperModel[]>([]);
  const [ollama, setOllama] = useState<string[]>([]);
  const [checking, setChecking] = useState(false);

  function check() {
    const { ollamaBaseUrl, defaultWhisperModel } = useSettingsStore.getState();
    const url = ollamaBaseUrl.trim() || undefined;
    setChecking(true);
    Promise.all([
      getPipelineStatus(url).then(setStatus).catch(console.error),
      listWhisperModels()
        .then((models) => {
          setWhisper(models);
          // Nothing chosen yet: the one the app is set up with, else the recommended or first.
          const preferred =
            models.find((m) => m.active) ?? models.find((m) => m.recommended) ?? models[0];
          if (!defaultWhisperModel && preferred) {
            useSettingsStore.getState().setDefaultWhisperModel(preferred.path);
          }
        })
        .catch(console.error),
      listOllamaModels(url)
        .then(setOllama)
        .catch(() => setOllama([])),
    ]).finally(() => setChecking(false));
  }

  useEffect(check, []);

  return { status, whisper, ollama, checking, check };
}

interface RowProps {
  name: string;
  about?: string;
  children: React.ReactNode;
}

function Row({ name, about, children }: RowProps) {
  return (
    <div className="set">
      <div>
        <b>{name}</b>
        {about && <span>{about}</span>}
      </div>
      {children}
    </div>
  );
}

/** Each thing the app needs: what it is for, where it was found, whether it is there. */
function needs(status: PipelineStatus): [string, string, string, boolean][] {
  const python = status.diarizationPythonOk
    ? "Tells voices apart."
    : "Tells voices apart. Without it, everything else still works, and a stereo recording can still be split into two voices.";
  return [
    ["Graphics card", `${status.hardwareLabel}. ${status.hardwareDetail}`, "", true],
    ["Whisper", "Turns speech into text.", status.whisperCliPath, status.whisperCliOk],
    ["Whisper model", "The one set in .env.", status.activeModelPath, status.activeModelOk],
    ["FFmpeg", "Opens sound and video files.", status.ffmpegPath, status.ffmpegOk],
    ["yt-dlp", "Downloads from links.", status.ytdlpPath, status.ytdlpOk],
    ["Ollama", "Writes summaries and translations.", status.ollamaUrl, status.ollamaOk],
    ["Python", python, status.diarizationPythonPath, status.diarizationPythonOk],
    ["Hugging Face key", status.hfToken.detail, "", status.hfToken.ok],
  ];
}

export function Settings() {
  const settings = useSettingsStore();
  const { status, whisper, ollama, checking, check } = useComputer();
  const summariser = settings.defaultOllamaModel ?? ollama[0] ?? "";

  return (
    <>
      <header id="bar" data-tauri-drag-region />
      <div id="sheet" tabIndex={-1}>
        <h1>Settings</h1>

        <h2>Look</h2>
        <Row name="Page colour" about="For texts, summaries and this page.">
          <Choice
            label="Page colour"
            options={PAGES}
            value={settings.theme}
            onChange={settings.setTheme}
          />
        </Row>
        <Row
          name="Movement"
          about="Busy means playing or transcribing. A moving landscape uses the graphics card a little."
        >
          <Choice
            label="Movement"
            options={MOVEMENTS}
            value={settings.movement}
            onChange={settings.setMovement}
          />
        </Row>

        <h2>Models</h2>
        <Row name="Writing down" about="Used for new recordings.">
          {whisper.length > 0 ? (
            <select
              aria-label="Model for writing down"
              value={settings.defaultWhisperModel ?? ""}
              onChange={(e) => settings.setDefaultWhisperModel(e.target.value)}
            >
              {whisper.map((m) => (
                <option key={m.path} value={m.path}>
                  {modelName(m.name)}, {size(m.sizeMb)}
                </option>
              ))}
            </select>
          ) : (
            <span>No model was found.</span>
          )}
        </Row>
        <Row name="Summaries and translations" about="One of the models you have in Ollama.">
          {ollama.length > 0 ? (
            <select
              aria-label="Model for summaries and translations"
              value={summariser}
              onChange={(e) => settings.setDefaultOllamaModel(e.target.value)}
            >
              {!ollama.includes(summariser) && <option>{summariser}</option>}
              {ollama.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          ) : (
            <span>Ollama is not reachable.</span>
          )}
        </Row>
        <Row name="Telling voices apart" about="A model from Hugging Face.">
          <input
            className="field"
            aria-label="Model for telling voices apart"
            spellCheck={false}
            value={settings.diarizationModel}
            onChange={(e) => settings.setDiarizationModel(e.target.value)}
          />
        </Row>
        <HfTokenField status={status?.hfToken ?? null} onChanged={check} />
        <Row name="Ollama address" about="Only on this computer or your own network.">
          <input
            className="field"
            type="url"
            aria-label="Ollama address"
            spellCheck={false}
            placeholder="Leave empty to use the one in .env"
            value={settings.ollamaBaseUrl}
            onChange={(e) => settings.setOllamaBaseUrl(e.target.value)}
            onBlur={check}
          />
        </Row>

        <h2>What this computer has</h2>
        {status ? (
          <ul className="ready">
            {needs(status).map(([name, what, where, ok]) => (
              <li key={name} className={ok ? "ok" : "no"}>
                <b>{name}</b>
                <span>{what}</span>
                {where && <span>{where}</span>}
                <em>{ok ? "Ready" : "Missing"}</em>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">{checking ? "Looking…" : "It could not be looked at."}</p>
        )}
        {status?.recommendations.map((next) => (
          <p key={next} className="hint">
            {next}
          </p>
        ))}
        <p>
          <button type="button" className="tool" disabled={checking} onClick={check}>
            {checking ? "Checking…" : "Check again"}
          </button>
        </p>

        <h2>Copying a text</h2>
        <Row name="Copy as">
          <Choice
            label="Copy as"
            options={FORMATS}
            value={settings.copyFormat}
            onChange={settings.setCopyFormat}
          />
        </Row>
        <Row name="With times">
          <Choice
            label="With times"
            options={YES_NO}
            value={settings.copyTimestamps}
            onChange={settings.setCopyTimestamps}
          />
        </Row>
        <pre role="img" aria-label="How a copied text looks">
          {copyText(SAMPLE, settings.copyFormat, settings.copyTimestamps)}
        </pre>
      </div>
      <footer id="foot">
        <div className="do">
          <CloseButton />
        </div>
      </footer>
    </>
  );
}
