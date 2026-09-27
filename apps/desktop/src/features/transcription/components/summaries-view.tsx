import { listen } from "@tauri-apps/api/event";
import { Loader2, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { displayName, type JobMetadata, type Summary, timeAgo } from "@/lib/types";
import { cn, matchesQuery, tauriError } from "@/lib/utils";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import {
  deleteSummary,
  exportSummary,
  generateSummary,
  listOllamaModels,
  loadAllSummaries,
} from "../actions";
import { SummaryCard } from "./summary-card";

export function SummariesView() {
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const [prompt, setPrompt] = useState("");
  const [language, setLanguage] = useState("English");
  const { defaultOllamaModel, ollamaBaseUrl } = useSettingsStore();
  const [model, setModel] = useState(defaultOllamaModel ?? DEFAULT_OLLAMA_MODEL);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [pickerSearch, setPickerSearch] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState("");

  const promptAutoFocusRef = useCallback((node: HTMLTextAreaElement | null) => {
    if (node) node.focus();
  }, []);
  const searchRef = useRef<HTMLInputElement>(null);

  const allJobs = useJobsStore((s) => s.jobs);
  const jobsWithTranscripts = allJobs.filter((j) => j.transcript_json_path);

  // All unique tags present on jobs referenced by any summary.
  const availableTags = useMemo(() => {
    const tags = new Set<string>();
    for (const s of summaries) {
      for (const jobId of s.job_ids) {
        for (const tag of allJobs.find((j) => j.id === jobId)?.tags ?? []) {
          tags.add(tag);
        }
      }
    }
    return [...tags].sort();
  }, [summaries, allJobs]);

  // Summaries filtered by search + active tag chips (OR: matches any selected tag).
  const filteredSummaries = useMemo(() => {
    return summaries.filter((s) => {
      if (searchQuery.trim()) {
        const jobNames = s.job_ids
          .map((id) => allJobs.find((j) => j.id === id))
          .filter((j): j is JobMetadata => j !== undefined)
          .map((j) => displayName(j))
          .join(" ");
        if (!matchesQuery(`${s.prompt} ${s.model} ${s.language} ${jobNames}`, searchQuery))
          return false;
      }
      if (selectedTags.length > 0) {
        const summaryTags = s.job_ids.flatMap((id) => allJobs.find((j) => j.id === id)?.tags ?? []);
        if (!selectedTags.some((t) => summaryTags.includes(t))) return false;
      }
      return true;
    });
  }, [summaries, searchQuery, selectedTags, allJobs]);

  // Picker: selected jobs are always shown (pinned), unselected are filtered by pickerSearch.
  const { pinnedJobs, filteredUnselected } = useMemo(() => {
    const pinned = jobsWithTranscripts.filter((j) => selectedJobIds.includes(j.id));
    const unselected = jobsWithTranscripts.filter(
      (j) => !selectedJobIds.includes(j.id) && matchesQuery(displayName(j), pickerSearch)
    );
    return { pinnedJobs: pinned, filteredUnselected: unselected };
  }, [jobsWithTranscripts, selectedJobIds, pickerSearch]);

  useEffect(() => {
    loadAllSummaries()
      .then(setSummaries)
      .catch(console.error)
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    listOllamaModels(ollamaBaseUrl)
      .then(setAvailableModels)
      .catch(() => {});
  }, [ollamaBaseUrl]);

  useEffect(() => {
    if (!showForm) setPickerSearch("");
  }, [showForm]);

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

  function toggleJob(id: string) {
    setSelectedJobIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function onGenerate() {
    if (selectedJobIds.length === 0 || !prompt.trim()) return;

    const jobs = selectedJobIds
      .map((id) => allJobs.find((j) => j.id === id))
      .filter(
        (j): j is JobMetadata & { transcript_json_path: string } => !!j?.transcript_json_path
      );

    if (jobs.length === 0) return;

    const id = crypto.randomUUID();

    setGenerating(true);
    setGenError(null);
    setStreamingId(id);
    setStreamingContent("");
    setShowForm(false);

    try {
      const s = await generateSummary({
        id,
        jobIds: jobs.map((j) => j.id),
        transcriptJsonPaths: jobs.map((j) => j.transcript_json_path),
        prompt: prompt.trim(),
        language,
        model,
        ollamaBaseUrl,
      });
      setSummaries((prev) => [s, ...prev]);
      setPrompt("");
      setSelectedJobIds([]);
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

  async function onDelete(s: Summary) {
    await deleteSummary(s.job_ids[0], s.id).catch(console.error);
    setSummaries((prev) => prev.filter((x) => x.id !== s.id));
    if (expandedId === s.id) setExpandedId(null);
  }

  async function onDeleteAll() {
    await Promise.all(summaries.map((s) => deleteSummary(s.job_ids[0], s.id).catch(console.error)));
    setSummaries([]);
    setExpandedId(null);
  }

  async function onCopy(s: Summary) {
    await navigator.clipboard.writeText(s.content);
    setCopiedId(s.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const hasActiveSearch = searchQuery.trim().length > 0;
  const hasActiveFilter = hasActiveSearch || selectedTags.length > 0;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold">Summaries</span>
          {summaries.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {hasActiveFilter
                ? `${filteredSummaries.length} of ${summaries.length}`
                : `(${summaries.length})`}
            </span>
          )}
        </div>
        {!showForm && !generating && (
          <div className="flex items-center gap-0.5">
            {summaries.length > 0 && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    aria-label="Delete all summaries"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete all summaries?</AlertDialogTitle>
                    <AlertDialogDescription>
                      All {summaries.length} {summaries.length !== 1 ? "summaries" : "summary"} will
                      be permanently deleted. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={onDeleteAll}>
                      Delete all
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            {jobsWithTranscripts.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 text-xs"
                onClick={() => setShowForm(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                New summary
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Search bar — only shown when there are summaries and no form open */}
      {summaries.length > 0 && !showForm && !generating && (
        <div className="border-b px-4 py-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search summaries…"
              className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-8 text-xs outline-none ring-offset-background placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-offset-2"
            />
            {hasActiveSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  searchRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tag filter chips */}
      {availableTags.length > 0 && !showForm && !generating && (
        <div className="border-b px-4 py-2 flex flex-wrap gap-1.5">
          {availableTags.map((tag) => {
            const active = selectedTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  setSelectedTags((prev) =>
                    active ? prev.filter((t) => t !== tag) : [...prev, tag]
                  )
                }
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>
      )}

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 px-6 py-4">
          {/* Streaming preview */}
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
          {showForm && (
            <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
              <h3 className="text-sm font-medium">New summary</h3>

              {/* Transcription picker */}
              {jobsWithTranscripts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No transcriptions with completed transcripts yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Transcriptions</Label>
                    {selectedJobIds.length > 0 && (
                      <span className="text-[10px] text-muted-foreground">
                        {selectedJobIds.length} selected
                      </span>
                    )}
                  </div>

                  {/* Picker search */}
                  {jobsWithTranscripts.length > 5 && (
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                      <input
                        type="text"
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Find a transcription…"
                        className="w-full rounded-md border border-input bg-background py-1 pl-7 pr-7 text-xs outline-none ring-offset-background placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      />
                      {pickerSearch && (
                        <button
                          type="button"
                          onClick={() => setPickerSearch("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <div className="max-h-44 overflow-y-auto rounded-md border">
                    {/* Selected jobs — always visible, pinned at top */}
                    {pinnedJobs.length > 0 && (
                      <div>
                        {pinnedJobs.map((j) => (
                          <PickerRow key={j.id} job={j} checked onToggle={() => toggleJob(j.id)} />
                        ))}
                        {filteredUnselected.length > 0 && <div className="border-t" />}
                      </div>
                    )}

                    {/* Unselected jobs filtered by pickerSearch */}
                    {filteredUnselected.map((j) => (
                      <PickerRow
                        key={j.id}
                        job={j}
                        checked={false}
                        onToggle={() => toggleJob(j.id)}
                      />
                    ))}

                    {/* No results state */}
                    {pinnedJobs.length === 0 && filteredUnselected.length === 0 && (
                      <p className="px-3 py-3 text-xs text-muted-foreground">
                        No transcriptions match "{pickerSearch}".
                      </p>
                    )}
                  </div>

                  {selectedJobIds.length > 1 && (
                    <p className="text-[10px] text-muted-foreground">
                      {selectedJobIds.length} transcriptions will be combined.
                    </p>
                  )}
                </div>
              )}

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
                      placeholder="e.g. qwen2.5:7b"
                      className="flex h-8 w-full rounded-md border border-input bg-background px-3 text-xs font-mono outline-none ring-offset-background focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:opacity-50"
                    />
                  )}
                </div>
              </div>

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
                  disabled={generating || !prompt.trim() || selectedJobIds.length === 0}
                >
                  Generate
                </Button>
              </div>
            </div>
          )}

          {/* Empty state — no summaries at all */}
          {!loadingList && summaries.length === 0 && !showForm && !generating && (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <Sparkles className="h-8 w-8 text-muted-foreground/40" />
              <div>
                <p className="text-sm font-medium text-muted-foreground">No summaries yet</p>
                {jobsWithTranscripts.length === 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Transcribe some audio first, then generate summaries here.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Click "New summary" to generate one from your transcriptions.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* No search results state */}
          {!loadingList &&
            summaries.length > 0 &&
            filteredSummaries.length === 0 &&
            hasActiveFilter && (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <p className="text-sm text-muted-foreground">
                  No summaries match <span className="font-medium">"{searchQuery}"</span>
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-xs text-primary hover:underline"
                >
                  Clear search
                </button>
              </div>
            )}

          {loadingList && (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Loading…
            </div>
          )}

          {/* Summary list */}
          {filteredSummaries.map((s) => (
            <SummaryCard
              key={s.id}
              summary={s}
              allJobs={allJobs}
              expanded={expandedId === s.id}
              copied={copiedId === s.id}
              variant="global"
              onToggle={() => setExpandedId(expandedId === s.id ? null : s.id)}
              onCopy={() => onCopy(s)}
              onExport={() => exportSummary(s.job_ids[0], s.id).catch(console.error)}
              onDelete={() => onDelete(s)}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

function PickerRow({
  job,
  checked,
  onToggle,
}: {
  job: JobMetadata;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-muted/40">
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="h-3 w-3 accent-primary"
      />
      <span className="truncate text-foreground">{displayName(job)}</span>
      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
        {timeAgo(job.created_at)}
      </span>
    </label>
  );
}
