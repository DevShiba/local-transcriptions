import { listen } from "@tauri-apps/api/event";
import { Loader2, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_OLLAMA_MODEL, SUMMARY_LANGUAGES } from "@/lib/constants";
import { displayName, type JobMetadata, type Summary } from "@/lib/types";
import { cn, tauriError } from "@/lib/utils";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import {
  deleteSummary,
  exportSummary,
  generateSummary,
  listOllamaModels,
  loadSummaries,
} from "../actions";
import { SummaryCard } from "./summary-card";

interface SummaryPanelProps {
  job: JobMetadata;
}

export function SummaryPanel({ job }: SummaryPanelProps) {
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Form state
  const [prompt, setPrompt] = useState("");
  const [language, setLanguage] = useState("English");
  const [model, setModel] = useState(DEFAULT_OLLAMA_MODEL);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [selectedExtraJobIds, setSelectedExtraJobIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Streaming state
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState("");
  const ollamaBaseUrl = useSettingsStore((s) => s.ollamaBaseUrl);
  const defaultOllamaModel = useSettingsStore((s) => s.defaultOllamaModel);

  const promptAutoFocusRef = useCallback((node: HTMLTextAreaElement | null) => {
    if (node) node.focus();
  }, []);

  // All other jobs that have a transcript (for multi-job selection)
  const allJobs = useJobsStore((s) => s.jobs);
  const otherJobs = allJobs.filter((j) => j.id !== job.id && j.transcript_json_path);

  useEffect(() => {
    setLoadingList(true);
    loadSummaries(job.id)
      .then(setSummaries)
      .catch(console.error)
      .finally(() => setLoadingList(false));
  }, [job.id]);

  useEffect(() => {
    listOllamaModels(ollamaBaseUrl)
      .then((models) => {
        setAvailableModels(models);
        if (models.length > 0) {
          setModel(
            defaultOllamaModel && models.includes(defaultOllamaModel)
              ? defaultOllamaModel
              : models[0]
          );
        }
      })
      .catch(() => {});
  }, [ollamaBaseUrl, defaultOllamaModel]);

  // Listen for streaming tokens from the backend.
  useEffect(() => {
    if (!streamingId) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    listen<{ id: string; token: string }>("summary:token", (e) => {
      if (e.payload.id === streamingId) {
        setStreamingContent((prev) => prev + e.payload.token);
      }
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [streamingId]);

  async function onGenerate() {
    if (!job.transcript_json_path || !prompt.trim()) return;

    const id = crypto.randomUUID();
    const extraJobs = selectedExtraJobIds
      .map((jid) => allJobs.find((j) => j.id === jid))
      .filter(
        (j): j is JobMetadata & { transcript_json_path: string } => !!j?.transcript_json_path
      );

    const jobIds = [job.id, ...extraJobs.map((j) => j.id)];
    const transcriptJsonPaths = [
      job.transcript_json_path,
      ...extraJobs.map((j) => j.transcript_json_path),
    ];

    setGenerating(true);
    setGenError(null);
    setStreamingId(id);
    setStreamingContent("");
    setShowForm(false);

    try {
      const s = await generateSummary({
        id,
        jobIds,
        transcriptJsonPaths,
        prompt: prompt.trim(),
        language,
        model,
        ollamaBaseUrl,
      });
      setSummaries((prev) => [s, ...prev]);
      setPrompt("");
      setSelectedExtraJobIds([]);
      setExpandedId(s.id);
    } catch (e) {
      setGenError(tauriError(e, "Generation failed. Check that Ollama is running."));
      setShowForm(true);
    } finally {
      setGenerating(false);
      setStreamingId(null);
      setStreamingContent("");
    }
  }

  function toggleExtraJob(id: string) {
    setSelectedExtraJobIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function onDelete(s: Summary) {
    await deleteSummary(s.job_ids[0], s.id).catch(console.error);
    setSummaries((prev) => prev.filter((x) => x.id !== s.id));
    if (expandedId === s.id) setExpandedId(null);
  }

  async function onCopy(s: Summary) {
    await navigator.clipboard.writeText(s.content);
    setCopiedId(s.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="flex h-full flex-col">
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 px-6 py-4">
          {/* Live streaming preview */}
          {generating && (
            <div className="rounded-lg border bg-background p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Generating…</span>
              </div>
              {streamingContent && (
                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground">
                  {streamingContent}
                </pre>
              )}
            </div>
          )}

          {/* New summary form */}
          {showForm ? (
            <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
              <h3 className="text-sm font-medium">New summary</h3>

              <div className="space-y-1.5">
                <Label className="text-xs">What to summarize</Label>
                <Textarea
                  ref={promptAutoFocusRef}
                  placeholder="e.g. Extract all action items and decisions as bullet points"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  disabled={generating}
                  className="min-h-[80px] resize-none text-sm"
                />
              </div>

              <div className="flex gap-3">
                <div className="space-y-1.5 flex-1">
                  <Label className="text-xs">Output language</Label>
                  <Select value={language} onValueChange={setLanguage} disabled={generating}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUMMARY_LANGUAGES.map((l) => (
                        <SelectItem key={l} value={l} className="text-xs">
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5 flex-1">
                  <Label className="text-xs">
                    Model
                    {availableModels.length === 0 && (
                      <span className="ml-1 text-muted-foreground">(type manually)</span>
                    )}
                  </Label>
                  {availableModels.length > 0 ? (
                    <Select value={model} onValueChange={setModel} disabled={generating}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {availableModels.map((m) => (
                          <SelectItem key={m} value={m} className="text-xs font-mono">
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      disabled={generating}
                      placeholder="e.g. qwen2.5:14b"
                      className="flex h-8 w-full rounded-md border border-input bg-background px-3 text-xs font-mono outline-none ring-offset-background focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50"
                    />
                  )}
                </div>
              </div>

              {/* Multi-transcription selector */}
              {otherJobs.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    Include other transcriptions
                    <span className="ml-1 text-muted-foreground">(optional)</span>
                  </Label>
                  <div className="max-h-36 overflow-y-auto rounded-md border divide-y">
                    {otherJobs.map((j) => (
                      <label
                        key={j.id}
                        className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          checked={selectedExtraJobIds.includes(j.id)}
                          onChange={() => toggleExtraJob(j.id)}
                          className="h-3 w-3 accent-primary"
                        />
                        <span className="truncate text-foreground">{displayName(j)}</span>
                      </label>
                    ))}
                  </div>
                  {selectedExtraJobIds.length > 0 && (
                    <p className="text-[10px] text-muted-foreground">
                      {selectedExtraJobIds.length + 1} transcription
                      {selectedExtraJobIds.length + 1 > 1 ? "s" : ""} will be combined.
                    </p>
                  )}
                </div>
              )}

              {genError && (
                <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {genError}
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => {
                    setShowForm(false);
                    setGenError(null);
                  }}
                  disabled={generating}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs"
                  onClick={onGenerate}
                  disabled={generating || !prompt.trim() || !job.transcript_json_path}
                >
                  Generate
                </Button>
              </div>
            </div>
          ) : !generating ? (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              disabled={!job.transcript_json_path}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground transition-colors",
                job.transcript_json_path
                  ? "hover:border-primary hover:text-primary"
                  : "cursor-not-allowed opacity-50"
              )}
            >
              <Plus className="h-4 w-4" />
              New summary
            </button>
          ) : null}

          {/* Summary list */}
          {loadingList ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading…
            </div>
          ) : summaries.length === 0 && !showForm && !generating ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No summaries yet. Generate one above.
            </p>
          ) : (
            summaries.map((s) => (
              <SummaryCard
                key={s.id}
                summary={s}
                allJobs={allJobs}
                expanded={expandedId === s.id}
                copied={copiedId === s.id}
                variant="panel"
                onToggle={() => setExpandedId(expandedId === s.id ? null : s.id)}
                onCopy={() => onCopy(s)}
                onExport={() => exportSummary(s.job_ids[0], s.id).catch(console.error)}
                onDelete={() => onDelete(s)}
              />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
