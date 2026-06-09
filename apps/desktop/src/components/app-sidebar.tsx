import { ChevronRight, FileClock, Plus, Search, Settings, Sparkles, Trash2, X } from "lucide-react";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { deleteAllJobs as deleteAllJobsFromDisk } from "@/features/transcription/actions";
import { displayName, type JobMetadata, timeAgo } from "@/lib/types";
import { cn, matchesQuery } from "@/lib/utils";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";

const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 320;

function useSidebarResize() {
  const storedWidth = useSettingsStore((s) => s.sidebarWidth);
  const setSidebarWidth = useSettingsStore((s) => s.setSidebarWidth);
  // Local state drives the visual width during drag; avoids a disk write on every mousemove.
  const [width, setWidth] = useState(storedWidth);

  // Sync when the store hydrates from disk after app start.
  useEffect(() => {
    setWidth(storedWidth);
  }, [storedWidth]);

  const onDragStart = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();

      const onMouseMove = (ev: MouseEvent) => {
        setWidth(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, ev.clientX)));
      };

      const onMouseUp = (ev: MouseEvent) => {
        const final = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, ev.clientX));
        setSidebarWidth(final); // single store update + single disk write on release
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };

      document.body.style.cursor = "ew-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    },
    [setSidebarWidth]
  );

  return { width, onDragStart };
}

export function AppSidebar() {
  const { width, onDragStart } = useSidebarResize();
  const { view, selectedJobId, newJob, selectJob, openSettings, openSummaries } = useAppStore();
  const jobs = useJobsStore((s) => s.jobs);
  const deleteAllJobs = useJobsStore((s) => s.deleteAllJobs);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const hasSearch = search.trim().length > 0;

  const filteredJobs = useMemo(() => {
    if (!hasSearch) return jobs;
    return jobs.filter((j) => matchesQuery(`${displayName(j)} ${j.tags.join(" ")}`, search));
  }, [jobs, search, hasSearch]);

  const allTags = useMemo(() => [...new Set(jobs.flatMap((j) => j.tags))].sort(), [jobs]);

  const tagGroups = useMemo(() => {
    if (allTags.length === 0) return null;
    const groups = allTags.map((tag) => ({
      tag,
      jobs: jobs.filter((j) => j.tags.includes(tag)),
    }));
    const untagged = jobs.filter((j) => j.tags.length === 0);
    if (untagged.length > 0) groups.push({ tag: "", jobs: untagged });
    return groups;
  }, [allTags, jobs]);

  async function onDeleteAll() {
    await deleteAllJobsFromDisk().catch(console.error);
    deleteAllJobs();
    newJob();
  }

  return (
    <aside style={{ width }} className="relative flex h-full flex-col border-r bg-sidebar shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-3">
        <span className="text-sm font-semibold text-sidebar-foreground">Transcriptions</span>
        <div className="flex items-center gap-0.5">
          {jobs.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  aria-label="Delete all transcriptions"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete all transcriptions?</AlertDialogTitle>
                  <AlertDialogDescription>
                    All {jobs.length} transcription{jobs.length !== 1 ? "s" : ""} and their files
                    will be permanently deleted. This cannot be undone.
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
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={newJob}
            aria-label="New transcription"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Search */}
      {jobs.length > 0 && (
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search…"
              className="w-full rounded-md border border-input bg-background py-1 pl-6 pr-6 text-xs outline-none ring-offset-background placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-offset-2"
            />
            {hasSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  searchRef.current?.focus();
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Job list */}
      <ScrollArea className="min-h-0 flex-1">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <FileClock className="h-7 w-7 text-muted-foreground/50" />
            <p className="text-xs text-muted-foreground">
              No transcriptions yet.
              <br />
              Drop a file to get started.
            </p>
          </div>
        ) : hasSearch ? (
          filteredJobs.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted-foreground">
              No results for "{search}"
            </p>
          ) : (
            <ul className="px-1.5 py-1">
              {filteredJobs.map((job) => (
                <JobRow
                  key={job.id}
                  job={job}
                  selected={selectedJobId === job.id && view === "job-detail"}
                  onSelect={() => selectJob(job.id)}
                />
              ))}
            </ul>
          )
        ) : tagGroups ? (
          <ul className="px-1.5 py-1">
            {tagGroups.map(({ tag, jobs: groupJobs }) => (
              <TagSection
                key={tag || "__untagged__"}
                tag={tag}
                jobs={groupJobs}
                selectedJobId={selectedJobId}
                view={view}
                onSelect={selectJob}
              />
            ))}
          </ul>
        ) : (
          <ul className="px-1.5 py-1">
            {jobs.map((job) => (
              <JobRow
                key={job.id}
                job={job}
                selected={selectedJobId === job.id && view === "job-detail"}
                onSelect={() => selectJob(job.id)}
              />
            ))}
          </ul>
        )}
      </ScrollArea>

      {/* Footer buttons */}
      <div className="border-t px-3 py-3 space-y-1">
        <button
          type="button"
          onClick={newJob}
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
            view === "new-job"
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          )}
        >
          <Plus className="h-3.5 w-3.5" />
          New transcription
        </button>
        <button
          type="button"
          onClick={openSummaries}
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
            view === "summaries"
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          )}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Summaries
        </button>
        <button
          type="button"
          onClick={openSettings}
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
            view === "settings"
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          )}
        >
          <Settings className="h-3.5 w-3.5" />
          Settings
        </button>
      </div>

      {/* Resize handle */}
      <button
        type="button"
        aria-label="Drag to resize sidebar"
        onMouseDown={onDragStart}
        className="absolute inset-y-0 right-0 w-1 cursor-ew-resize border-none bg-transparent p-0 hover:bg-primary/20 active:bg-primary/30 transition-colors"
      />
    </aside>
  );
}

function TagSection({
  tag,
  jobs,
  selectedJobId,
  view,
  onSelect,
}: {
  tag: string;
  jobs: JobMetadata[];
  selectedJobId: string | null;
  view: string;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);

  return (
    <li className="mb-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-1 rounded-md px-2 py-1 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
      >
        <ChevronRight
          className={cn("h-3 w-3 shrink-0 transition-transform", open && "rotate-90")}
        />
        <span className="min-w-0 flex-1 truncate">{tag || "Untagged"}</span>
        <span className="shrink-0 tabular-nums">{jobs.length}</span>
      </button>
      {open && (
        <ul className="ml-3 border-l pl-1">
          {jobs.map((job) => (
            <JobRow
              key={job.id}
              job={job}
              selected={selectedJobId === job.id && view === "job-detail"}
              onSelect={() => onSelect(job.id)}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function JobRow({
  job,
  selected,
  onSelect,
}: {
  job: JobMetadata;
  selected: boolean;
  onSelect: () => void;
}) {
  const failed = job.status === "failed";

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "flex w-full flex-col rounded-md px-2 py-2 text-left transition-colors",
          selected
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
        )}
      >
        <span className={cn("truncate text-xs font-medium", failed && "text-destructive")}>
          {displayName(job)}
        </span>
        <span className="mt-0.5 text-[10px] text-muted-foreground">
          {failed ? "Failed" : timeAgo(job.created_at)}
        </span>
      </button>
    </li>
  );
}
