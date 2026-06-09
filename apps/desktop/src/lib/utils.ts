import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function matchesQuery(text: string, query: string): boolean {
  if (!query.trim()) return true;
  const haystack = normalize(text);
  return normalize(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

/** Extracts a user-facing message from a Tauri invoke rejection, which rejects with a string. */
export function tauriError(e: unknown, fallback: string): string {
  return typeof e === "string" ? e : fallback;
}
