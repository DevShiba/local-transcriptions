import { Textarea } from "@/components/ui/textarea";
import { formatMs, type TranscriptSegment } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatSpeakerLabel } from "../export-utils";
import { highlightText, speakerColor } from "../transcript-utils.tsx";

interface SegmentRowProps {
  segment: TranscriptSegment;
  index: number;
  showSpeaker: boolean;
  prevSpeaker: string | null;
  speakerNames: Record<string, string>;
  speakers: string[];
  isEditing: boolean;
  isActive: boolean;
  onTextChange?: (text: string) => void;
  onSpeakerChange?: (speaker: string | null) => void;
  onTimestampClick?: () => void;
  searchQuery?: string;
  isSearchActiveMatch?: boolean;
}

export function SegmentRow({
  segment,
  index,
  showSpeaker,
  prevSpeaker,
  speakerNames,
  speakers,
  isEditing,
  isActive,
  onTextChange,
  onSpeakerChange,
  onTimestampClick,
  searchQuery,
  isSearchActiveMatch,
}: SegmentRowProps) {
  const speakerChanged = showSpeaker && segment.speaker !== prevSpeaker;
  const displayLabel = segment.speaker
    ? speakerNames[segment.speaker] || formatSpeakerLabel(segment.speaker)
    : undefined;

  return (
    <li
      data-segment-index={index}
      className={cn(
        "group flex items-start gap-3 rounded-sm px-2 py-1 text-sm transition-colors",
        !isEditing && "hover:bg-muted/40",
        isActive && "bg-primary/10",
        isSearchActiveMatch && "bg-amber-50 dark:bg-amber-950/30",
        speakerChanged && "mt-3"
      )}
    >
      {onTimestampClick ? (
        <button
          type="button"
          onClick={onTimestampClick}
          title="Seek to this position"
          className="w-12 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground transition-colors hover:text-primary"
        >
          {formatMs(segment.start_ms)}
        </button>
      ) : (
        <span className="w-12 shrink-0 pt-0.5 font-mono text-xs text-muted-foreground">
          {formatMs(segment.start_ms)}
        </span>
      )}

      {showSpeaker &&
        (isEditing ? (
          <select
            value={segment.speaker ?? ""}
            onChange={(e) => onSpeakerChange?.(e.target.value || null)}
            className="mt-0.5 h-5 shrink-0 rounded border border-border bg-background px-1 text-[10px] outline-none hover:border-primary focus:border-primary"
            style={{
              borderLeftColor: segment.speaker ? speakerColor(segment.speaker) : undefined,
              borderLeftWidth: 2,
              color: segment.speaker ? speakerColor(segment.speaker) : undefined,
            }}
          >
            {speakers.map((s) => (
              <option key={s} value={s} style={{ color: "inherit" }}>
                {speakerNames[s] || formatSpeakerLabel(s)}
              </option>
            ))}
          </select>
        ) : (
          <span
            className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor: segment.speaker
                ? speakerColor(segment.speaker)
                : "hsl(var(--muted-foreground))",
            }}
            title={displayLabel}
          />
        ))}

      {isEditing ? (
        <Textarea
          value={segment.text}
          onChange={(e) => onTextChange?.(e.target.value)}
          className="min-h-0 flex-1 rounded-sm border-input px-1.5 py-0.5 text-sm leading-relaxed"
        />
      ) : (
        <span className="flex-1 leading-relaxed text-foreground">
          {searchQuery ? highlightText(segment.text.trim(), searchQuery) : segment.text.trim()}
        </span>
      )}
    </li>
  );
}
