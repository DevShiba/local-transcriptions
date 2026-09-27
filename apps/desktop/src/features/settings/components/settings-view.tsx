import { CheckCircle2, Monitor, Moon, RefreshCw, Sun, XCircle } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
import {
  getPipelineStatus,
  listOllamaModels,
  listWhisperModels,
  type PipelineStatus,
  type WhisperModel,
} from "@/features/transcription/actions";
import { cn } from "@/lib/utils";
import { type CopyFormat, type Theme, useSettingsStore } from "@/store/settings";
import { HfTokenField } from "./hf-token-field";

const COPY_FORMATS: { value: CopyFormat; label: string; description: string }[] = [
  {
    value: "text",
    label: "Plain text",
    description: "Human-readable, one line per segment",
  },
  {
    value: "json",
    label: "JSON",
    description: "Array of objects, ready to use in code",
  },
];

export function SettingsView() {
  const {
    copyFormat,
    copyTimestamps,
    theme,
    defaultWhisperModel,
    defaultOllamaModel,
    ollamaBaseUrl,
    diarizationModel,
    setCopyFormat,
    setCopyTimestamps,
    setTheme,
    setDefaultWhisperModel,
    setDefaultOllamaModel,
    setOllamaBaseUrl,
    setDiarizationModel,
  } = useSettingsStore();

  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus | null>(null);
  const [whisperModels, setWhisperModels] = useState<WhisperModel[]>([]);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [runtimeLoading, setRuntimeLoading] = useState(false);

  const rescanRuntime = () => {
    const endpointOverride = ollamaBaseUrl.trim() || undefined;
    setRuntimeLoading(true);
    void Promise.all([
      getPipelineStatus(endpointOverride)
        .then(setPipelineStatus)
        .catch(() => {}),
      listWhisperModels()
        .then((models) => {
          setWhisperModels(models);
          // Auto-select if nothing saved yet: prefer .env-active, else first found.
          if (!defaultWhisperModel && models.length > 0) {
            const preferred =
              models.find((m) => m.active) ?? models.find((m) => m.recommended) ?? models[0];
            setDefaultWhisperModel(preferred.path);
          }
        })
        .catch(() => {}),
      listOllamaModels(endpointOverride)
        .then(setOllamaModels)
        .catch(() => {}),
    ]).finally(() => setRuntimeLoading(false));
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional mount-only effect; auto-select runs once on startup
  useEffect(() => {
    rescanRuntime();
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-6 py-4">
        <h1 className="text-base font-semibold">Settings</h1>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="mx-auto max-w-lg space-y-6 px-6 py-5">
          {/* Appearance */}
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-medium">Appearance</h2>
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4">
              <Label className="text-sm">Theme</Label>
              <ThemePicker value={theme} onChange={setTheme} />
            </div>
          </div>

          <Separator />

          {/* Models */}
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-medium">Models</h2>
                <p className="text-xs text-muted-foreground">
                  Default model for each pipeline step. Can be overridden per job.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={rescanRuntime}
                disabled={runtimeLoading}
              >
                <RefreshCw className={cn("h-3.5 w-3.5", runtimeLoading && "animate-spin")} />
                Rescan
              </Button>
            </div>
            <Separator />

            {/* Local endpoint */}
            <div className="space-y-2">
              <Label className="text-sm">Local endpoint</Label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={ollamaBaseUrl}
                  onChange={(e) => setOllamaBaseUrl(e.target.value)}
                  onBlur={rescanRuntime}
                  placeholder="Use OLLAMA_BASE_URL from .env"
                  className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 font-mono text-xs outline-none ring-offset-background focus:ring-2 focus:ring-ring focus:ring-offset-2"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={rescanRuntime}
                  disabled={runtimeLoading}
                >
                  Probe
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Leave blank to use the .env value. Local Ollama only; public cloud API endpoints are
                intentionally unsupported.
              </p>
            </div>

            <Separator />

            {/* Transcription model */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label className="text-sm">Transcription</Label>
                <p className="text-xs text-muted-foreground">Whisper .bin model file</p>
              </div>
              {whisperModels.length > 0 ? (
                <Select value={defaultWhisperModel ?? ""} onValueChange={setDefaultWhisperModel}>
                  <SelectTrigger className="w-56">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    {whisperModels.map((m) => (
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
              ) : (
                <span className="text-xs text-muted-foreground">No models detected</span>
              )}
            </div>

            {/* Summary model */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label className="text-sm">Summary</Label>
                <p className="text-xs text-muted-foreground">Ollama model for AI summaries</p>
              </div>
              {ollamaModels.length > 0 ? (
                <Select
                  value={defaultOllamaModel ?? ollamaModels[0]}
                  onValueChange={setDefaultOllamaModel}
                >
                  <SelectTrigger className="w-56">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    {ollamaModels.map((m) => (
                      <SelectItem key={m} value={m}>
                        <span className="font-mono text-xs">{m}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="text-xs text-muted-foreground">Ollama not reachable</span>
              )}
            </div>

            {/* Diarization model */}
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label className="text-sm">Diarization</Label>
                <p className="text-xs text-muted-foreground">Pyannote HuggingFace model ID</p>
              </div>
              <input
                type="text"
                value={diarizationModel}
                onChange={(e) => setDiarizationModel(e.target.value)}
                className="h-9 w-56 rounded-md border border-input bg-background px-3 font-mono text-xs outline-none ring-offset-background focus:ring-2 focus:ring-ring focus:ring-offset-2"
              />
            </div>

            <HfTokenField status={pipelineStatus?.hfToken ?? null} onChanged={rescanRuntime} />
          </div>

          <Separator />

          {/* Pipeline status */}
          {pipelineStatus && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-medium">Pipeline status</h2>
                <p className="text-xs text-muted-foreground">
                  Tools and hardware detected from your local setup.
                </p>
              </div>
              <Separator />
              <div className="space-y-2.5">
                <StatusRow
                  ok
                  label="Hardware"
                  detail={`${pipelineStatus.hardwareLabel} - ${pipelineStatus.hardwareDetail}`}
                />
                <StatusRow
                  ok={pipelineStatus.whisperCliOk}
                  label="Whisper CLI"
                  detail={pipelineStatus.whisperCliPath}
                />
                <StatusRow
                  ok={pipelineStatus.activeModelOk}
                  label="Whisper model (.env)"
                  detail={pipelineStatus.activeModelPath}
                />
                <StatusRow
                  ok={pipelineStatus.ffmpegOk}
                  label="FFmpeg"
                  detail={pipelineStatus.ffmpegPath}
                />
                <StatusRow
                  ok={pipelineStatus.ytdlpOk}
                  label="yt-dlp"
                  detail={pipelineStatus.ytdlpPath}
                />
                <StatusRow
                  ok={pipelineStatus.diarizationPythonOk}
                  label="Diarization — Python"
                  detail={pipelineStatus.diarizationPythonPath}
                />
                <StatusRow
                  ok={pipelineStatus.hfToken.ok}
                  label="Diarization — HF token"
                  detail={pipelineStatus.hfToken.detail}
                />
                <StatusRow
                  ok={pipelineStatus.ollamaOk}
                  label="Ollama"
                  detail={
                    pipelineStatus.ollamaOk
                      ? pipelineStatus.ollamaUrl
                      : `${pipelineStatus.ollamaUrl} — not reachable`
                  }
                />
              </div>
              {pipelineStatus.recommendations.length > 0 && (
                <div className="space-y-2 rounded-md border bg-muted/30 px-3 py-2.5">
                  <p className="text-xs font-medium">Next steps</p>
                  <div className="space-y-1">
                    {pipelineStatus.recommendations.map((item) => (
                      <p key={item} className="text-[11px] leading-relaxed text-muted-foreground">
                        {item}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <Separator />

          {/* Copy behavior */}
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-medium">Copy behavior</h2>
              <p className="text-xs text-muted-foreground">
                Controls what gets put in your clipboard when you hit Copy on a transcript.
              </p>
            </div>

            <Separator />

            {/* Format */}
            <div className="space-y-2">
              <Label className="text-sm">Format</Label>
              <div className="flex gap-2">
                {COPY_FORMATS.map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setCopyFormat(f.value)}
                    className={cn(
                      "flex flex-1 flex-col gap-0.5 rounded-md border px-3 py-2.5 text-left transition-colors",
                      copyFormat === f.value
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span className="text-xs font-medium">{f.label}</span>
                    <span className="text-[10px] leading-tight">{f.description}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Timestamps */}
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Include timestamps</Label>
                <p className="text-xs text-muted-foreground">
                  Prepend the start time to each segment
                </p>
              </div>
              <Switch
                checked={copyTimestamps}
                onCheckedChange={setCopyTimestamps}
                aria-label="Include timestamps when copying"
              />
            </div>

            <Separator />

            {/* Live preview */}
            <div className="space-y-1.5">
              <Label className="text-sm text-muted-foreground">Preview</Label>
              <pre className="rounded-md bg-muted px-3 py-2.5 font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap">
                {buildPreview(copyFormat, copyTimestamps)}
              </pre>
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}

const THEME_OPTIONS: { value: Theme; label: string; icon: React.ReactNode }[] = [
  { value: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" /> },
  { value: "system", label: "System", icon: <Monitor className="h-3.5 w-3.5" /> },
  { value: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" /> },
];

function ThemePicker({ value, onChange }: { value: Theme; onChange: (t: Theme) => void }) {
  return (
    <div className="flex rounded-md border p-0.5 gap-0.5">
      {THEME_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            "flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
            value === opt.value
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {opt.icon}
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function StatusRow({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-2">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-500" />
      ) : (
        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium">{label}</p>
        <p className="truncate text-[10px] text-muted-foreground font-mono">{detail}</p>
      </div>
    </div>
  );
}

function buildPreview(format: CopyFormat, timestamps: boolean): string {
  const segments = [
    { ts: "0:03", speaker: "John", text: "Hey, how's it going?" },
    { ts: "0:07", speaker: "Jane", text: "Pretty good, thanks for asking." },
    { ts: "0:11", speaker: "John", text: "Glad to hear it." },
  ];

  if (format === "json") {
    return JSON.stringify(
      segments.map(({ ts, speaker, text }) => ({
        ...(timestamps ? { timestamp: ts } : {}),
        speaker,
        text,
      })),
      null,
      2
    );
  }

  return segments
    .map(({ ts, speaker, text }) =>
      [timestamps ? `[${ts}]` : null, `${speaker}:`, text].filter(Boolean).join(" ")
    )
    .join("\n");
}
