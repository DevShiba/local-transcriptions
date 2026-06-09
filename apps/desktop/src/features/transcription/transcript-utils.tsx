import type React from "react";

export function highlightText(text: string, query: string): React.ReactNode {
  const q = query.toLowerCase();
  const nodes: React.ReactNode[] = [];
  const lower = text.toLowerCase();
  let lastIdx = 0;
  let idx = lower.indexOf(q);
  let key = 0;
  while (idx !== -1) {
    if (idx > lastIdx) nodes.push(text.slice(lastIdx, idx));
    nodes.push(
      <mark
        key={key++}
        className="rounded-sm bg-yellow-200 text-yellow-900 dark:bg-yellow-700 dark:text-yellow-100"
      >
        {text.slice(idx, idx + query.length)}
      </mark>
    );
    lastIdx = idx + query.length;
    idx = lower.indexOf(q, lastIdx);
  }
  if (lastIdx < text.length) nodes.push(text.slice(lastIdx));
  return nodes.length === 0 ? text : nodes;
}

export function speakerColor(speaker: string): string {
  const match = /(\d+)/.exec(speaker);
  const n = match ? Number.parseInt(match[1], 10) : 0;
  const hue = Math.round((n * 137.508) % 360);
  return `hsl(${hue}, 65%, 48%)`;
}
