import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Globe,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { displayName, formatMs, type JobMetadata, timeAgo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import {
  deleteJobAudio as deleteJobAudioOnDisk,
  deleteJob as deleteJobOnDisk,
  updateJobTitle as persistJobTitle,
} from "../actions";
import { formatSpeakerLabel } from "../export-utils";
import { useAudioPlayer } from "../hooks/use-audio-player";
import { useTags } from "../hooks/use-tags";
import { useTranscript } from "../hooks/use-transcript";
import { useTranscriptEdit } from "../hooks/use-transcript-edit";
import { useTranscriptSearch } from "../hooks/use-transcript-search";
import { useTranslation } from "../hooks/use-translation";
import { useNewJobStore } from "../store";
import { speakerColor } from "../transcript-utils.tsx";
import { AudioPlayerBar } from "./audio-player-bar";
import { ExportDialog } from "./export-dialog";
import { SearchBar } from "./search-bar";
import { SegmentRow } from "./segment-row";
import { TranslatePickerBar } from "./translate-picker-bar";

export function JobDetailView({ jobId }: { jobId: string }) {
  const job = useJobsStore((s) => s.jobs.find((j) => j.id === jobId));

  if (!job) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Transcription not found.
      </div>
    );
  }

  return <TranscriptViewer job={job} />;
}

function TranscriptViewer({ job }: { job: JobMetadata }) {
  const transcript = useTranscript(job.transcript_json_path);
  const audio = useAudioPlayer(job.normalized_audio_path, transcript.data);
  const edit = useTranscriptEdit({
    transcriptPath: job.transcript_json_path,
    data: transcript.data,
    setData: (d) => transcript.setData(d),
    speakerNames: transcript.speakerNames,
    setSpeakerNames: transcript.setSpeakerNames,
  });
  const translation = useTranslation(job);
  const tags = useTags(job);

  const activeData = edit.isEditing
    ? edit.editData
    : translation.viewMode === "original"
      ? transcript.data
      : (translation.activeTranslation ?? transcript.data);

  const search = useTranscriptSearch(activeData);

  const newJob = useAppStore((s) => s.newJob);
  const prefillFromJob = useNewJobStore((s) => s.prefillFromJob);
  const deleteJob = useJobsStore((s) => s.deleteJob);
  const clearJobAudio = useJobsStore((s) => s.clearJobAudio);
  const updateJobTitle = useJobsStore((s) => s.updateJobTitle);
  const copyFormat = useSettingsStore((s) => s.copyFormat);
  const copyTimestamps = useSettingsStore((s) => s.copyTimestamps);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const titleAutoFocusRef = useCallback((node: HTMLInputElement | null) => {
    if (node) {
      node.focus();
      node.select();
    }
  }, []);

  const tagInputAutoFocusRef = useCallback((node: HTMLInputElement | null) => {
    if (node) node.focus();
  }, []);

  const name = displayName(job);
  const hasSpeakers = activeData?.segments.some((s) => s.speaker) ?? false;
  const speakers = hasSpeakers
    ? ([...new Set(activeData?.segments.map((s) => s.speaker).filter(Boolean))] as string[])
    : [];
  const showPlayerBar = !edit.isEditing && !!job.normalized_audio_path;

  function onEnterEdit() {
    if (!transcript.data) return;
    audio.audioRef.current?.pause();
    edit.enter();
    search.close();
    translation.setIsPickerOpen(false);
  }

  function onTitleEdit() {
    setTitleDraft(job.title ?? "");
    setIsEditingTitle(true);
  }

  function onTitleSave() {
    const trimmed = titleDraft.trim();
    updateJobTitle(job.id, trimmed);
    setIsEditingTitle(false);
    persistJobTitle(job.id, trimmed || null).catch(console.error);
  }

  function onTitleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") onTitleSave();
    if (e.key === "Escape") setIsEditingTitle(false);
  }

  function onDelete() {
    deleteJob(job.id);
    newJob();
    deleteJobOnDisk(job.id).catch(console.error);
  }

  function onRemoveAudio() {
    audio.audioRef.current?.pause();
    clearJobAudio(job.id);
    deleteJobAudioOnDisk(job.id).catch(console.error);
  }

  function onRetranscribe() {
    prefillFromJob(job);
    newJob();
  }

  async function onCopy() {
    if (!transcript.data) return;
    const hasSpeakersInData = transcript.data.segments.some((s) => s.speaker);
    const { speakerNames } = transcript;

    let text: string;
    if (copyFormat === "json") {
      text = JSON.stringify(
        transcript.data.segments.map((seg) => ({
          ...(copyTimestamps ? { timestamp: formatMs(seg.start_ms) } : {}),
          ...(hasSpeakersInData && seg.speaker
            ? { speaker: speakerNames[seg.speaker] || formatSpeakerLabel(seg.speaker) }
            : {}),
          text: seg.text.trim(),
        })),
        null,
        2
      );
    } else {
      text = transcript.data.segments
        .map((seg) => {
          const parts: string[] = [];
          if (copyTimestamps) parts.push(`[${formatMs(seg.start_ms)}]`);
          if (hasSpeakersInData && seg.speaker)
            parts.push(`${speakerNames[seg.speaker] || formatSpeakerLabel(seg.speaker)}:`);
          parts.push(seg.text.trim());
          return parts.join(" ");
        })
        .join("\n");
    }

    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex h-full flex-col">
      {audio.audioSrc && (
        // biome-ignore lint/a11y/useMediaCaption: transcript IS the caption
        <audio
          ref={audio.audioRef}
          src={audio.audioSrc}
          preload="metadata"
          onTimeUpdate={audio.onTimeUpdate}
          onLoadedMetadata={audio.onLoadedMetadata}
          onPlay={audio.onPlay}
          onPause={audio.onPause}
          onEnded={audio.onEnded}
          onError={audio.onError}
        />
      )}

      {/* Header */}
      <div className="border-b px-6 py-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            {isEditingTitle ? (
              <Input
                ref={titleAutoFocusRef}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={onTitleKeyDown}
                onBlur={onTitleSave}
                className="h-7 text-base font-semibold"
                placeholder="Transcription title"
              />
            ) : (
              <button
                type="button"
                onClick={onTitleEdit}
                className="group flex max-w-full items-center gap-1.5 text-base font-semibold"
                title="Click to rename"
              >
                <span className="truncate">{name}</span>
                <Pencil className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-50" />
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {job.completed_at ? timeAgo(job.completed_at) : timeAgo(job.created_at)}
              {" · "}
              {job.language.toUpperCase()}
            </span>

            {!edit.isEditing && transcript.data && (
              <>
                {Object.keys(job.translations ?? {}).length > 0 && (
                  <div className="flex h-7 items-center overflow-hidden rounded-md border text-xs">
                    <button
                      type="button"
                      onClick={() => translation.setViewMode("original")}
                      className={cn(
                        "px-2 py-1 transition-colors",
                        translation.viewMode === "original"
                          ? "bg-muted font-medium"
                          : "text-muted-foreground hover:bg-muted/50"
                      )}
                    >
                      Original
                    </button>
                    {Object.keys(job.translations ?? {}).map((lang) => (
                      <div key={lang} className="contents">
                        <div className="h-4 w-px bg-border" />
                        <button
                          type="button"
                          onClick={() => translation.setViewMode(lang)}
                          className={cn(
                            "px-2 py-1 transition-colors",
                            translation.viewMode === lang
                              ? "bg-muted font-medium"
                              : "text-muted-foreground hover:bg-muted/50"
                          )}
                        >
                          {lang}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <Button
                  variant="ghost"
                  size="icon"
                  className={cn("h-7 w-7", translation.isPickerOpen && "bg-muted")}
                  onClick={() => translation.setIsPickerOpen(!translation.isPickerOpen)}
                  aria-label={
                    Object.keys(job.translations ?? {}).length > 0 ? "Re-translate" : "Translate"
                  }
                  title={
                    Object.keys(job.translations ?? {}).length > 0 ? "Re-translate" : "Translate"
                  }
                >
                  <Globe className="h-3.5 w-3.5" />
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  className={cn("h-7 px-2 text-xs", search.isOpen && "bg-muted")}
                  onClick={search.isOpen ? search.close : search.open}
                  aria-label="Search in transcript"
                >
                  <Search className="mr-1 h-3 w-3" />
                  Search
                </Button>

                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onCopy}>
                  {copied ? (
                    <Check className="mr-1 h-3 w-3 text-green-500" />
                  ) : (
                    <Copy className="mr-1 h-3 w-3" />
                  )}
                  {copied ? "Copied!" : "Copy"}
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setExportOpen(true)}
                >
                  <Download className="mr-1 h-3 w-3" />
                  Export
                </Button>

                {translation.viewMode === "original" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={onEnterEdit}
                  >
                    <Pencil className="mr-1 h-3 w-3" />
                    Edit
                  </Button>
                )}
              </>
            )}

            {!edit.isEditing &&
              !["queued", "downloading", "normalizing", "transcribing", "diarizing"].includes(
                job.status
              ) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={onRetranscribe}
                  title={
                    job.status === "failed"
                      ? "Retry transcription"
                      : "Re-transcribe with different settings"
                  }
                >
                  <RefreshCw className="mr-1 h-3 w-3" />
                  {job.status === "failed" ? "Retry" : "Re-transcribe"}
                </Button>
              )}

            {edit.isEditing && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={edit.cancel}
                  disabled={edit.isSaving}
                >
                  <X className="mr-1 h-3 w-3" />
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={edit.save}
                  disabled={edit.isSaving}
                >
                  {edit.isSaving ? (
                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                  ) : (
                    <Check className="mr-1 h-3 w-3" />
                  )}
                  Save
                </Button>
              </>
            )}

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  disabled={edit.isEditing}
                  aria-label="Delete transcription"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete transcription?</AlertDialogTitle>
                  <AlertDialogDescription>
                    "{name}" will be removed from your list. The audio file is not affected.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={onDelete}>
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {/* Speaker legend */}
        {hasSpeakers && (
          <div className="mt-2 flex flex-wrap gap-3">
            {speakers.map((speaker) => (
              <div key={speaker} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: speakerColor(speaker) }}
                />
                {edit.isEditing ? (
                  <Input
                    value={transcript.speakerNames[speaker] ?? ""}
                    placeholder={formatSpeakerLabel(speaker)}
                    onChange={(e) =>
                      transcript.setSpeakerNames((prev) => ({
                        ...prev,
                        [speaker]: e.target.value,
                      }))
                    }
                    className="h-6 w-28 px-1.5 text-xs"
                  />
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {transcript.speakerNames[speaker] || formatSpeakerLabel(speaker)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Tags */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Tag className="h-3 w-3 shrink-0 text-muted-foreground/60" />
          {job.tags.map((tag) => (
            <span
              key={tag}
              className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
            >
              {tag}
              <button
                type="button"
                onClick={() => tags.remove(tag)}
                className="ml-0.5 opacity-60 hover:opacity-100"
                aria-label={`Remove tag ${tag}`}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          {tags.isAdding ? (
            <div className="relative">
              <input
                ref={tagInputAutoFocusRef}
                value={tags.input}
                onChange={(e) => tags.setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") tags.add();
                  if (e.key === "Escape") {
                    tags.setInput("");
                    tags.setIsAdding(false);
                  }
                }}
                onBlur={tags.add}
                placeholder="tag name"
                className="h-5 w-24 rounded-full border bg-background px-2 text-xs outline-none focus:border-primary"
              />
              {tags.suggestions.length > 0 && (
                <div className="absolute left-0 top-full z-50 mt-1 min-w-[7rem] max-h-40 overflow-y-auto rounded-md border bg-popover shadow-md">
                  {tags.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        tags.apply(suggestion);
                      }}
                      className="flex w-full items-center px-3 py-1.5 text-xs hover:bg-muted"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => tags.setIsAdding(true)}
              className="flex items-center gap-0.5 rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <Plus className="h-2.5 w-2.5" />
              Add tag
            </button>
          )}
        </div>

        {edit.saveError && <p className="mt-2 text-xs text-destructive">{edit.saveError}</p>}
      </div>

      {/* Transcript area */}
      <div className="flex min-h-0 flex-1 flex-col">
        {showPlayerBar && (
          <AudioPlayerBar
            currentTime={audio.currentTime}
            duration={audio.duration}
            isPlaying={audio.isPlaying}
            hasError={audio.hasError}
            volume={audio.volume}
            onTogglePlay={audio.togglePlay}
            onSeek={audio.seek}
            onVolumeChange={audio.changeVolume}
            onToggleMute={audio.toggleMute}
            onRemove={audio.hasError ? undefined : onRemoveAudio}
          />
        )}

        {translation.isPickerOpen && !edit.isEditing && (
          <TranslatePickerBar
            selectedLanguage={translation.selectedLanguage}
            onLanguageChange={translation.setSelectedLanguage}
            ollamaModels={translation.ollamaModels}
            selectedModel={translation.selectedModel}
            onModelChange={translation.setSelectedModel}
            isTranslating={translation.isTranslating}
            onTranslate={translation.translate}
            onClose={() => translation.setIsPickerOpen(false)}
          />
        )}

        {search.isOpen && !edit.isEditing && (
          <SearchBar
            query={search.query}
            onQueryChange={search.setQuery}
            matchIndex={search.matchIndex}
            matchCount={search.matchingIndices.length}
            onNext={search.next}
            onPrev={search.prev}
            onClose={search.close}
          />
        )}

        <ScrollArea className="min-h-0 flex-1">
          <div className="px-6 py-4">
            {translation.viewMode === "original" && transcript.loading && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading transcript…
              </div>
            )}
            {translation.viewMode === "original" && transcript.error && (
              <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{transcript.error}</span>
              </div>
            )}
            {translation.viewMode === "original" &&
              !transcript.loading &&
              !transcript.error &&
              !job.transcript_json_path && (
                <p className="text-sm text-muted-foreground">
                  No transcript available for this job.
                </p>
              )}

            {translation.viewMode !== "original" && translation.isTranslating && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Translating {transcript.data?.segments.length ?? ""} segments to{" "}
                {translation.viewMode}…
              </div>
            )}
            {translation.viewMode !== "original" && translation.translationError && (
              <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{translation.translationError}</span>
              </div>
            )}

            {activeData && (
              <>
                <ol className="space-y-0.5">
                  {activeData.segments.map((seg, i) => (
                    <SegmentRow
                      // biome-ignore lint/suspicious/noArrayIndexKey: segments have no stable id; index is correct here
                      key={i}
                      index={i}
                      segment={seg}
                      showSpeaker={hasSpeakers}
                      prevSpeaker={i > 0 ? activeData.segments[i - 1].speaker : null}
                      speakerNames={transcript.speakerNames}
                      isEditing={edit.isEditing}
                      isActive={i === audio.activeSegmentIndex}
                      speakers={speakers}
                      onTextChange={
                        edit.isEditing ? (text) => edit.changeSegmentText(i, text) : undefined
                      }
                      onSpeakerChange={
                        edit.isEditing ? (spk) => edit.changeSegmentSpeaker(i, spk) : undefined
                      }
                      onTimestampClick={
                        audio.audioSrc !== null ? () => audio.seekToMs(seg.start_ms) : undefined
                      }
                      searchQuery={!edit.isEditing && search.isOpen ? search.query : undefined}
                      isSearchActiveMatch={
                        !edit.isEditing && search.matchingIndices[search.matchIndex] === i
                      }
                    />
                  ))}
                </ol>
                {translation.viewMode !== "original" && !translation.isTranslating && (
                  <p className="mt-4 text-xs text-muted-foreground">
                    AI translation · may contain errors
                  </p>
                )}
              </>
            )}
          </div>
        </ScrollArea>
      </div>

      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        job={job}
        data={transcript.data}
        translationCache={translation.translationCache}
        hasSpeakers={hasSpeakers}
        speakerNames={transcript.speakerNames}
        initialLanguage={translation.viewMode}
      />
    </div>
  );
}
