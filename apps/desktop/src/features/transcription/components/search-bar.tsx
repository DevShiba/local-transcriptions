import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { useCallback } from "react";

interface SearchBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  matchIndex: number;
  matchCount: number;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

export function SearchBar({
  query,
  onQueryChange,
  matchIndex,
  matchCount,
  onNext,
  onPrev,
  onClose,
}: SearchBarProps) {
  const autoFocusRef = useCallback((node: HTMLInputElement | null) => {
    if (node) node.focus();
  }, []);

  return (
    <div className="flex items-center gap-2 border-b bg-muted/10 px-6 py-2">
      <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      <input
        ref={autoFocusRef}
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          else if (e.key === "Enter") e.shiftKey ? onPrev() : onNext();
        }}
        placeholder="Search in transcript…"
        className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      {query.trim() &&
        (matchCount > 0 ? (
          <span className="shrink-0 tabular-nums text-xs text-muted-foreground">
            {matchIndex + 1} / {matchCount}
          </span>
        ) : (
          <span className="shrink-0 text-xs text-muted-foreground">No results</span>
        ))}
      <button
        type="button"
        onClick={onPrev}
        disabled={matchCount === 0}
        className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
        aria-label="Previous match"
      >
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={matchCount === 0}
        className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
        aria-label="Next match"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Close search"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
