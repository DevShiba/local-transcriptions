import { AlertCircle, Pause, Play, Trash2, Volume1, Volume2, VolumeX } from "lucide-react";
import { formatMs } from "@/lib/types";

interface AudioPlayerBarProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  hasError: boolean;
  volume: number;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onRemove?: () => void;
}

export function AudioPlayerBar({
  currentTime,
  duration,
  isPlaying,
  hasError,
  volume,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onRemove,
}: AudioPlayerBarProps) {
  if (hasError) {
    return (
      <div className="flex items-center gap-2 border-b bg-muted/20 px-6 py-3 text-xs text-muted-foreground">
        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
        Audio file not found.
      </div>
    );
  }

  const VolumeIcon = volume === 0 ? VolumeX : volume <= 0.5 ? Volume1 : Volume2;

  return (
    <div className="flex items-center gap-3 border-b bg-muted/20 px-6 py-3">
      <button
        type="button"
        onClick={onTogglePlay}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-85"
        aria-label={isPlaying ? "Pause" : "Play"}
      >
        {isPlaying ? (
          <Pause className="h-3 w-3 fill-current" />
        ) : (
          <Play className="h-3 w-3 translate-x-px fill-current" />
        )}
      </button>

      <span className="w-10 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
        {formatMs(currentTime * 1000)}
      </span>

      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.1}
        value={currentTime}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="flex-1 cursor-pointer"
        style={{ accentColor: "var(--primary)", height: "4px" }}
        aria-label="Audio position"
      />

      <span className="w-10 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
        {formatMs(duration * 1000)}
      </span>

      <button
        type="button"
        onClick={onToggleMute}
        className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
        aria-label={volume === 0 ? "Unmute" : "Mute"}
      >
        <VolumeIcon className="h-3.5 w-3.5" />
      </button>

      <input
        type="range"
        min={0}
        max={1}
        step={0.02}
        value={volume}
        onChange={(e) => onVolumeChange(Number(e.target.value))}
        className="w-20 shrink-0 cursor-pointer"
        style={{ accentColor: "var(--primary)", height: "4px" }}
        aria-label="Volume"
      />

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="shrink-0 text-muted-foreground transition-colors hover:text-destructive"
          aria-label="Remove audio file"
          title="Remove audio to free disk space"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
