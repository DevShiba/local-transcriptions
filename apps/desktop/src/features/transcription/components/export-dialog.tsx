import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { JobMetadata, TranscriptData } from "@/lib/types";
import { displayName } from "@/lib/types";
import { cn, tauriError } from "@/lib/utils";
import { readTranscript, saveTextFile } from "../actions";
import {
  EXPORT_FORMATS,
  type ExportFormat,
  formatAsJson,
  formatAsSrt,
  formatAsTxt,
  formatAsVtt,
} from "../export-utils";

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: JobMetadata;
  data: TranscriptData | null;
  translationCache: Record<string, TranscriptData>;
  hasSpeakers: boolean;
  speakerNames: Record<string, string>;
  initialLanguage: string;
}

export function ExportDialog({
  open,
  onOpenChange,
  job,
  data,
  translationCache,
  hasSpeakers,
  speakerNames,
  initialLanguage,
}: ExportDialogProps) {
  const [exportLanguage, setExportLanguage] = useState(initialLanguage);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("txt");
  const [exportTimestamps, setExportTimestamps] = useState(true);
  const [exportSpeakers, setExportSpeakers] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setExportLanguage(initialLanguage);
      setExportError(null);
    }
    onOpenChange(nextOpen);
  }

  async function onExport() {
    if (!data) return;
    setIsExporting(true);
    try {
      let exportData = data;
      if (exportLanguage !== "original") {
        exportData =
          translationCache[exportLanguage] ??
          (job.translations?.[exportLanguage]
            ? await readTranscript(job.translations[exportLanguage])
            : data);
      }

      const opts = { timestamps: exportTimestamps, speakers: exportSpeakers && hasSpeakers };
      let content: string;
      switch (exportFormat) {
        case "txt":
          content = formatAsTxt(exportData, opts, speakerNames);
          break;
        case "srt":
          content = formatAsSrt(exportData, opts, speakerNames);
          break;
        case "vtt":
          content = formatAsVtt(exportData, opts, speakerNames);
          break;
        case "json":
          content = formatAsJson(exportData, opts);
          break;
      }

      const meta = EXPORT_FORMATS.find((f) => f.value === exportFormat);
      if (!meta) return;
      const base = (job.title || displayName(job))
        .replace(/[<>:"/\\|?*]/g, "_")
        .slice(0, 60)
        .trim();
      const langSuffix = exportLanguage !== "original" ? `_${exportLanguage}` : "";
      await saveTextFile({
        content,
        suggestedName: `${base}${langSuffix}.${meta.ext}`,
        filterName: meta.label,
        filterExt: meta.ext,
      });

      onOpenChange(false);
    } catch (e) {
      setExportError(tauriError(e, "Export failed. Try again."));
    } finally {
      setIsExporting(false);
    }
  }

  const translations = job.translations ?? {};

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Export transcript</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          {Object.keys(translations).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Language
              </p>
              <div className="flex flex-wrap gap-1.5">
                {["original", ...Object.keys(translations)].map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setExportLanguage(lang)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs transition-colors",
                      exportLanguage === lang
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {lang === "original" ? "Original" : lang}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Format
            </p>
            <div className="grid grid-cols-2 gap-2">
              {EXPORT_FORMATS.map(({ value, label, ext, description }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setExportFormat(value)}
                  className={cn(
                    "flex flex-col gap-0.5 rounded-md border px-3 py-2 text-left text-xs transition-colors",
                    exportFormat === value
                      ? "border-primary bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  <span className="font-medium">
                    {label}
                    <span className="ml-1 opacity-50">.{ext}</span>
                  </span>
                  <span className="opacity-70">{description}</span>
                </button>
              ))}
            </div>
          </div>

          {(exportFormat === "txt" || exportFormat === "json" || hasSpeakers) && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Options
              </p>
              <div className="space-y-2.5">
                {(exportFormat === "txt" || exportFormat === "json") && (
                  // biome-ignore lint/a11y/noLabelWithoutControl: Shadcn Checkbox renders as a button; wrapping label forwards click correctly
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <Checkbox
                      checked={exportTimestamps}
                      onCheckedChange={(v) => setExportTimestamps(!!v)}
                    />
                    <span className="text-sm">Include timestamps</span>
                  </label>
                )}
                {hasSpeakers && (
                  // biome-ignore lint/a11y/noLabelWithoutControl: Shadcn Checkbox renders as a button; wrapping label forwards click correctly
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <Checkbox
                      checked={exportSpeakers}
                      onCheckedChange={(v) => setExportSpeakers(!!v)}
                    />
                    <span className="text-sm">Include speaker labels</span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex-col items-stretch gap-2 sm:flex-row sm:items-center">
          {exportError && <p className="flex-1 text-xs text-destructive">{exportError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={onExport} disabled={isExporting}>
              {isExporting ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Download className="mr-1 h-3 w-3" />
              )}
              Export file
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
