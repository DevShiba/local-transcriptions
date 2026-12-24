import { useEffect } from "react";
import { player } from "@/features/transcription/hooks/use-audio-player";
import { useAppStore } from "@/store/app";

const FIELDS = "input:not([type=range]), textarea, select, [contenteditable]";
/** While one of these is open, the keys are its own. */
const OVER = "dialog[open], #menu";

/** Escape, Space to play and Ctrl+F, as they work on every screen. */
export function useKeys() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector(OVER)) return;
      const { view, editing, go } = useAppStore.getState();
      const target = e.target as Element;
      const typing = !!target.closest?.(FIELDS);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (view !== "text") go("find");
      } else if (editing) {
        return;
      } else if (e.key === "Escape") {
        // Leaving a half-written question would lose it.
        if (typing && (view === "text" || view === "summaries" || view === "settings")) return;
        if (view !== "main" && view !== "job") go("main");
      } else if (e.key === " " && !typing && !target.closest?.("button")) {
        if (view !== "main" && view !== "text") return;
        e.preventDefault();
        player.toggle();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
}
