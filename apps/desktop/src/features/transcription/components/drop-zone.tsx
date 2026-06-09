import { listen } from "@tauri-apps/api/event";
import { Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pickAudioFile } from "../actions";
import { useNewJobStore } from "../store";

const ACCEPTED = new Set(["mp3", "mp4", "wav", "m4a", "ogg", "flac", "webm"]);

function fileExtension(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export function DropZone() {
  const { filePath, setFilePath } = useNewJobStore();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragCounter = useRef(0);

  // Stable ref so the Tauri listener always calls the latest acceptFile
  const acceptRef = useRef<(path: string) => void>(() => undefined);
  acceptRef.current = (path: string) => {
    const name = path.split(/[\\/]/).pop() ?? path;
    const ext = fileExtension(name);
    if (!ACCEPTED.has(ext)) {
      setError(`Unsupported format: .${ext}`);
      return;
    }
    setError(null);
    setFilePath(path);
  };

  // Listen for real paths from Tauri's native drag-drop handler
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    listen<string>("file:dropped", (event) => {
      acceptRef.current(event.payload);
    }).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  function onDragEnter(e: React.DragEvent) {
    e.preventDefault();
    dragCounter.current += 1;
    setDragging(true);
  }

  function onDragLeave(e: React.DragEvent) {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current === 0) setDragging(false);
  }

  function onDragOver(e: React.DragEvent) {
    e.preventDefault();
  }

  function onDrop(e: React.DragEvent) {
    // Prevent browser default; the real path comes via the Tauri file:dropped event
    e.preventDefault();
    dragCounter.current = 0;
    setDragging(false);
  }

  async function onBrowse() {
    const path = await pickAudioFile();
    if (path) acceptRef.current(path);
  }

  const fileName = filePath ? filePath.split(/[\\/]/).pop() : null;

  return (
    <section
      aria-label="Audio file drop zone"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 transition-colors",
        dragging
          ? "border-primary bg-primary/5"
          : "border-border bg-muted/30 hover:border-muted-foreground/50",
        filePath && "border-primary/40 bg-primary/5"
      )}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <Upload className="h-8 w-8 text-muted-foreground" aria-hidden="true" />

      {fileName ? (
        <div className="text-center">
          <p className="text-sm font-medium text-foreground">{fileName}</p>
          <button
            type="button"
            className="mt-1 text-xs text-muted-foreground underline-offset-2 hover:underline"
            onClick={() => {
              setFilePath(null);
              setError(null);
            }}
          >
            Remove
          </button>
        </div>
      ) : (
        <div className="text-center">
          <p className="text-sm text-muted-foreground">Drop an audio file here</p>
          <p className="mt-0.5 text-xs text-muted-foreground/70">
            MP3, MP4, WAV, M4A, OGG, FLAC, WebM
          </p>
        </div>
      )}

      <Button variant="outline" size="sm" onClick={onBrowse} className="mt-1">
        Browse…
      </Button>

      {error && <p className="text-xs text-destructive">{error}</p>}
    </section>
  );
}
