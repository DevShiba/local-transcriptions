import { listen } from "@tauri-apps/api/event";
import { AlertTriangle, Loader2, Mic, MicOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AudioQuality } from "@/lib/types";
import { cn, tauriError } from "@/lib/utils";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import {
  getPipelineStatus,
  listWhisperModels,
  type PipelineStatus,
  startTranscription,
  type WhisperModel,
} from "../actions";
import { type Language, type SpeakerMode, useNewJobStore } from "../store";
import { DropZone } from "./drop-zone";

const LANGUAGES: { value: Language; label: string }[] = [
  { value: "auto", label: "Auto-detect" },
  { value: "en", label: "English" },
  { value: "pt", label: "Portuguese" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "ja", label: "Japanese" },
  { value: "zh", label: "Chinese" },
];

const QUALITY_OPTIONS: { value: AudioQuality; label: string; description: string }[] = [
  { value: "best", label: "Best", description: "Highest available bitrate" },
  { value: "medium", label: "Medium", description: "Up to 128 kbps" },
  { value: "low", label: "Low", description: "Smallest file" },
];

function isValidYouTubeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.hostname === "youtube.com" ||
      url.hostname === "www.youtube.com" ||
      url.hostname === "youtu.be" ||
      url.hostname === "m.youtube.com"
    );
  } catch {
    return false;
  }
}

export function NewJobView() {
  const {
    inputMode,
    filePath,
    url,
    audioQuality,
    title,
    speakerMode,
    numSpeakers,
    diarize,
    twoChannel,
    language,
    whisperModel,
    isRunning,
    runError,
    progress,
    setInputMode,
    setUrl,
    setAudioQuality,
    setTitle,
    setSpeakerMode,
    setNumSpeakers,
    setDiarize,
    setTwoChannel,
    setLanguage,
    setWhisperModel,
    setRunning,
    setRunError,
    setProgress,
    reset,
  } = useNewJobStore();

  const addJob = useJobsStore((s) => s.addJob);
  const selectJob = useAppStore((s) => s.selectJob);
  const openSettings = useAppStore((s) => s.openSettings);
  const { defaultWhisperModel, diarizationModel } = useSettingsStore();

  const [availableModels, setAvailableModels] = useState<WhisperModel[]>([]);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional — reads settings once on mount to pick a default model; re-running on settings change would reset user's in-session selection
  useEffect(() => {
    listWhisperModels()
      .then((models) => {
        setAvailableModels(models);
        if (models.length > 0 && whisperModel === null) {
          const preferred =
            models.find((m) => m.path === defaultWhisperModel) ??
            models.find((m) => m.active) ??
            models.find((m) => m.recommended) ??
            models[0];
          setWhisperModel(preferred.path);
        }
      })
      .catch(() => {});
    getPipelineStatus()
      .then(setPipelineStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    listen<{ stage: string; pct: number }>("transcription:progress", (event) => {
      setProgress(event.payload);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [setProgress]);

  const urlValid = isValidYouTubeUrl(url);
  const pipelineReady =
    pipelineStatus === null || // still loading — stay optimistic
    (pipelineStatus.whisperCliOk && pipelineStatus.activeModelOk);
  const canStart =
    !isRunning &&
    pipelineReady &&
    ((inputMode === "file" && filePath !== null) || (inputMode === "url" && urlValid));
  // Diarization needs the Python/pyannote environment, which the Windows installer does not ship.
  const diarizationAvailable = pipelineStatus === null || pipelineStatus.diarizationPythonOk;
  const effectiveDiarize = diarize && diarizationAvailable;

  async function onStart() {
    setRunning(true);
    setRunError(null);
    setProgress(null);
    try {
      const resolvedDiarizationModel = effectiveDiarize && !twoChannel ? diarizationModel : null;
      const resolvedNumSpeakers = speakerMode === "manual" ? numSpeakers : null;
      const common = {
        title,
        language,
        diarize: effectiveDiarize,
        numSpeakers: resolvedNumSpeakers,
        modelPath: whisperModel,
        diarizationModel: resolvedDiarizationModel,
      };
      const source =
        inputMode === "file" && filePath !== null
          ? { inputPath: filePath, twoChannel }
          : { ytdlpUrl: url, audioQuality, twoChannel: false };
      const job = await startTranscription({ ...common, ...source });
      addJob(job);
      reset();
      selectJob(job.id);
    } catch (e) {
      setRunError(tauriError(e, "Operation failed. Check the logs."));
    } finally {
      setRunning(false);
      setProgress(null);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-6 py-4">
        <h1 className="text-base font-semibold">New transcription</h1>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto max-w-lg space-y-6 px-6 py-5">
          {pipelineStatus && (!pipelineStatus.whisperCliOk || !pipelineStatus.activeModelOk) && (
            <SetupWarningBanner status={pipelineStatus} onOpenSettings={openSettings} />
          )}

          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="job-title">Title</Label>
            <Input
              id="job-title"
              placeholder={
                inputMode === "url"
                  ? "Optional — defaults to video title"
                  : "Optional — defaults to filename"
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isRunning}
            />
          </div>

          <Separator />

          {/* Input source */}
          <Tabs value={inputMode} onValueChange={(v) => setInputMode(v as typeof inputMode)}>
            <TabsList className="w-full">
              <TabsTrigger value="file" className="flex-1" disabled={isRunning}>
                Audio file
              </TabsTrigger>
              <TabsTrigger value="url" className="flex-1" disabled={isRunning}>
                YouTube URL
              </TabsTrigger>
            </TabsList>

            <TabsContent value="file" className="mt-3">
              <DropZone />
            </TabsContent>

            <TabsContent value="url" className="mt-3 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="yt-url">YouTube URL</Label>
                <Input
                  id="yt-url"
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=…"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  disabled={isRunning}
                  className={cn(
                    url.length > 0 &&
                      !urlValid &&
                      "border-destructive focus-visible:ring-destructive"
                  )}
                />
                {url.length > 0 && !urlValid && (
                  <p className="text-xs text-destructive">Enter a valid YouTube URL.</p>
                )}
              </div>

              {/* Audio quality */}
              <div className="space-y-1.5">
                <Label>Audio quality</Label>
                <div className="flex gap-2">
                  {QUALITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setAudioQuality(opt.value)}
                      className={cn(
                        "flex flex-1 flex-col rounded-md border px-3 py-2 text-left text-xs transition-colors disabled:opacity-50",
                        audioQuality === opt.value
                          ? "border-primary bg-primary/5 text-foreground"
                          : "border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span className="font-medium">{opt.label}</span>
                      <span className="mt-0.5 text-[10px] opacity-70">{opt.description}</span>
                    </button>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>

          <Separator />

          {/* Speaker diarization */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-medium">Speaker diarization</Label>
                <p className="text-xs text-muted-foreground">
                  {diarizationAvailable
                    ? "Identify and label individual speakers"
                    : "Unavailable: no Python diarization environment found"}
                </p>
              </div>
              <Switch
                checked={effectiveDiarize}
                onCheckedChange={setDiarize}
                disabled={isRunning || !diarizationAvailable}
                aria-label="Toggle speaker diarization"
              />
            </div>

            {effectiveDiarize && (
              <div className="space-y-3 pl-1">
                <div className="flex gap-2">
                  {(["auto", "manual"] as SpeakerMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={isRunning}
                      onClick={() => setSpeakerMode(m)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50",
                        speakerMode === m
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {m === "auto" ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
                      {m === "auto" ? "Auto-detect" : "Set count"}
                    </button>
                  ))}
                </div>

                {speakerMode === "manual" && (
                  <div className="flex items-center gap-3">
                    <Label htmlFor="num-speakers" className="text-sm">
                      Number of speakers
                    </Label>
                    <Input
                      id="num-speakers"
                      type="number"
                      min={1}
                      max={20}
                      value={numSpeakers}
                      disabled={isRunning}
                      onChange={(e) =>
                        setNumSpeakers(Math.max(1, Math.min(20, Number(e.target.value))))
                      }
                      className="w-20"
                    />
                  </div>
                )}

                {/* Two-channel split — file mode only (not applicable to YouTube) */}
                {inputMode === "file" && (
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-sm">Two-channel stereo split</Label>
                      <p className="text-xs text-muted-foreground">
                        Each stereo channel is a separate speaker
                      </p>
                    </div>
                    <Switch
                      checked={twoChannel}
                      onCheckedChange={setTwoChannel}
                      disabled={isRunning}
                      aria-label="Enable two-channel stereo split"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <Separator />

          {/* Whisper model — shown whenever at least one model is detected */}
          {availableModels.length >= 1 && (
            <>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label className="text-sm font-medium">Whisper model</Label>
                  <p className="text-xs text-muted-foreground">Model used for transcription</p>
                </div>
                <Select
                  value={whisperModel ?? ""}
                  onValueChange={setWhisperModel}
                  disabled={isRunning}
                >
                  <SelectTrigger className="w-52">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableModels.map((m) => (
                      <SelectItem key={m.path} value={m.path}>
                        <span className="font-mono text-xs">{m.name}</span>
                        <span className="ml-2 text-[10px] text-muted-foreground">
                          {m.sizeMb} MB
                        </span>
                        {m.recommended && (
                          <span className="ml-2 text-[10px] text-primary">recommended</span>
                        )}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Separator />
            </>
          )}

          {/* Language */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label className="text-sm font-medium">Language</Label>
              <p className="text-xs text-muted-foreground">Hint for the transcription model</p>
            </div>
            <Select
              value={language}
              onValueChange={(v) => setLanguage(v as Language)}
              disabled={isRunning}
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </ScrollArea>

      {/* Footer */}
      <div className="border-t px-6 py-4">
        <div className="mx-auto flex max-w-lg flex-col gap-3">
          {runError && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {runError}
            </p>
          )}

          {isRunning && <ProgressSection progress={progress} inputMode={inputMode} />}

          <div className="flex justify-end">
            <Button disabled={!canStart} onClick={onStart} className="px-8">
              {isRunning && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isRunning ? "Processing…" : "Start transcription"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SetupWarningBanner({
  status,
  onOpenSettings,
}: {
  status: PipelineStatus;
  onOpenSettings: () => void;
}) {
  const issues: string[] = [];
  if (!status.whisperCliOk)
    issues.push("whisper-cli not found — build it and set WHISPER_CLI in .env");
  if (!status.activeModelOk) issues.push("Whisper model not found — set WHISPER_MODEL in .env");

  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-800/60 dark:bg-amber-950/20">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Setup required</p>
          <ul className="mt-1 space-y-0.5">
            {issues.map((issue) => (
              <li key={issue} className="text-xs text-amber-700 dark:text-amber-400">
                {issue}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-2 text-xs font-medium text-amber-700 underline underline-offset-2 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-200"
          >
            Open Settings to see full status →
          </button>
        </div>
      </div>
    </div>
  );
}

const STAGE_LABELS: Record<string, string> = {
  downloading: "Downloading audio",
  normalizing: "Normalizing audio",
  transcribing: "Transcribing",
  diarizing: "Identifying speakers",
  completed: "Done",
};

function ProgressSection({
  progress,
  inputMode,
}: {
  progress: { stage: string; pct: number } | null;
  inputMode: string;
}) {
  const label = progress ? (STAGE_LABELS[progress.stage] ?? progress.stage) : "Starting…";
  const isTranscribing = progress?.stage === "transcribing";
  const isDownloading = progress?.stage === "downloading" && inputMode === "url";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        {isTranscribing && progress && <span className="tabular-nums">{progress.pct}%</span>}
      </div>
      <Progress value={isTranscribing ? (progress?.pct ?? 0) : null} className="h-1.5" />
      {isDownloading && (
        <p className="text-[10px] text-muted-foreground">
          This may take a moment depending on video length and connection speed.
        </p>
      )}
    </div>
  );
}
