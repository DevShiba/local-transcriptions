import { Check, ChevronDown, ChevronRight, Copy, Download, Layers, Trash2 } from "lucide-react";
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
import { displayName, type JobMetadata, type Summary, timeAgo } from "@/lib/types";

interface SummaryCardProps {
  summary: Summary;
  allJobs: JobMetadata[];
  expanded: boolean;
  copied: boolean;
  /**
   * "global" — shows job chips in the collapsed header (SummariesView style)
   * "panel"  — shows job chips in the expanded body when multi-job (SummaryPanel style)
   */
  variant?: "global" | "panel";
  onToggle: () => void;
  onCopy: () => void;
  onExport: () => void;
  onDelete: () => void;
}

export function SummaryCard({
  summary,
  allJobs,
  expanded,
  copied,
  variant = "global",
  onToggle,
  onCopy,
  onExport,
  onDelete,
}: SummaryCardProps) {
  const shortPrompt =
    summary.prompt.length > 80 ? `${summary.prompt.slice(0, 80)}…` : summary.prompt;
  const isMultiJob = summary.job_ids.length > 1;

  const jobNames = summary.job_ids
    .map((id) => allJobs.find((j) => j.id === id))
    .filter((j): j is JobMetadata => j !== undefined)
    .map((j) => displayName(j));

  return (
    <div className="rounded-lg border bg-background shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-2 px-4 py-3 text-left"
      >
        <span className="mt-0.5 shrink-0 text-muted-foreground">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium leading-snug text-foreground">{shortPrompt}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
            <span>{timeAgo(summary.created_at)}</span>
            <span>·</span>
            <span className="font-mono">{summary.model}</span>
            <span>·</span>
            <span>{summary.language}</span>
            {isMultiJob && (
              <>
                <span>·</span>
                <span className="flex items-center gap-0.5">
                  <Layers className="h-2.5 w-2.5" />
                  {summary.job_ids.length} recordings
                </span>
              </>
            )}
          </div>
          {variant === "global" && jobNames.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {jobNames.map((name) => (
                <span
                  key={name}
                  className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                >
                  {name}
                </span>
              ))}
            </div>
          )}
        </div>
        <div
          role="none"
          className="ml-2 flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onCopy}
            className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Copy summary"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-green-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onExport}
            className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Export summary as text file"
            title="Save as .txt"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                className="rounded p-1 text-muted-foreground transition-colors hover:text-destructive"
                aria-label="Delete summary"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete summary?</AlertDialogTitle>
                <AlertDialogDescription>
                  "{shortPrompt}" will be permanently deleted.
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
      </button>

      {expanded && (
        <div className="border-t px-4 py-3">
          {variant === "panel" && isMultiJob && (
            <div className="mb-2 flex flex-wrap gap-1">
              {summary.job_ids.map((jid) => {
                const j = allJobs.find((x) => x.id === jid);
                return j ? (
                  <span
                    key={jid}
                    className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                  >
                    {displayName(j)}
                  </span>
                ) : null;
              })}
            </div>
          )}
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground">
            {summary.content}
          </pre>
        </div>
      )}
    </div>
  );
}
