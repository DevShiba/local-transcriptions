import type React from "react";
import { normalize } from "@/lib/utils";

/**
 * Every place the words appear, ignoring case and accents, as start and end among the letters of
 * the text.
 */
export function findRanges(text: string, query: string): [number, number][] {
  const needle = normalize(query.trim());
  if (!needle) return [];
  // Where each letter of the plain text comes from.
  const from: number[] = [];
  const flat = [...text]
    .map((c, i) => {
      const plain = normalize(c);
      for (let k = 0; k < plain.length; k++) from.push(i);
      return plain;
    })
    .join("");
  const found: [number, number][] = [];
  for (let i = flat.indexOf(needle); i !== -1; i = flat.indexOf(needle, i + needle.length)) {
    found.push([from[i], from[i + needle.length - 1] + 1]);
  }
  return found;
}

/** Marks every place the words appear; `here` is the one the person is at. */
export function highlightText(text: string, query: string, here = -1): React.ReactNode {
  const found = findRanges(text, query);
  if (found.length === 0) return text;
  const chars = [...text];
  const nodes: React.ReactNode[] = [];
  let done = 0;
  found.forEach(([start, end], i) => {
    if (start > done) nodes.push(chars.slice(done, start).join(""));
    nodes.push(
      <mark key={start} className={i === here ? "here" : undefined}>
        {chars.slice(start, end).join("")}
      </mark>
    );
    done = end;
  });
  if (done < chars.length) nodes.push(chars.slice(done).join(""));
  return nodes;
}
