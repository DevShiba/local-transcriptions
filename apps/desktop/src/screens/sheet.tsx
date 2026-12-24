import { useEffect, useState } from "react";
import { useAppStore } from "@/store/app";

/** Puts the page away. */
export function CloseButton() {
  const go = useAppStore((s) => s.go);
  return (
    <button type="button" className="pill line" onClick={() => go("main")}>
      Close
    </button>
  );
}

/** Copies, and says on the button for a moment how it went. */
export function CopyButton({ text }: { text: () => string }) {
  const [said, setSaid] = useState("");

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), 1400);
    return () => clearTimeout(timer);
  }, [said]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setSaid("Copied");
    } catch {
      setSaid("Not allowed here");
    }
  }

  return (
    <button type="button" className="tool" disabled={!!said} onClick={copy}>
      {said || "Copy"}
    </button>
  );
}

interface ChoiceProps<T> {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}

/** One of a few, side by side. */
export function Choice<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
}: ChoiceProps<T>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot wrap this row of toggles
    <div className="picks" role="group" aria-label={label}>
      {options.map(([option, name]) => (
        <button
          key={name}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
