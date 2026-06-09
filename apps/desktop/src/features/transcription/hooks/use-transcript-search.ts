import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { TranscriptData } from "@/lib/types";

interface UseTranscriptSearchResult {
  isOpen: boolean;
  query: string;
  setQuery: (q: string) => void;
  matchIndex: number;
  matchingIndices: number[];
  open: () => void;
  close: () => void;
  next: () => void;
  prev: () => void;
}

export function useTranscriptSearch(activeData: TranscriptData | null): UseTranscriptSearchResult {
  const [isOpen, setIsOpen] = useState(false);
  const [query, _setQuery] = useState("");
  const [matchIndex, setMatchIndex] = useState(0);

  // Defer the expensive segment scan so keystrokes remain instant on large transcripts.
  const deferredQuery = useDeferredValue(query);

  const matchingIndices = useMemo(() => {
    if (!deferredQuery.trim() || !activeData) return [];
    const q = deferredQuery.toLowerCase();
    return activeData.segments
      .map((seg, i) => (seg.text.toLowerCase().includes(q) ? i : -1))
      .filter((i) => i !== -1);
  }, [deferredQuery, activeData]);

  // Reset navigation position whenever the query changes so matchIndex never
  // points to an out-of-bounds slot in the new matchingIndices array.
  function setQuery(q: string) {
    _setQuery(q);
    setMatchIndex(0);
  }

  useEffect(() => {
    if (matchingIndices.length === 0) return;
    document
      .querySelector(`[data-segment-index="${matchingIndices[matchIndex]}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [matchIndex, matchingIndices]);

  function open() {
    setIsOpen(true);
  }

  function close() {
    setIsOpen(false);
    _setQuery("");
    setMatchIndex(0);
  }

  function next() {
    if (matchingIndices.length === 0) return;
    setMatchIndex((i) => (i + 1) % matchingIndices.length);
  }

  function prev() {
    if (matchingIndices.length === 0) return;
    setMatchIndex((i) => (i - 1 + matchingIndices.length) % matchingIndices.length);
  }

  return {
    isOpen,
    query,
    setQuery,
    matchIndex,
    matchingIndices,
    open,
    close,
    next,
    prev,
  };
}
