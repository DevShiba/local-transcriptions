import type React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type HfTokenStatus, removeHfToken, saveHfToken } from "@/features/transcription/actions";
import { tauriError } from "@/lib/utils";

/**
 * Write-only token field: the value goes straight to the OS credential store and is never
 * read back, so the draft is the only copy the webview ever holds, and it is cleared on save.
 */
export function HfTokenField({
  status,
  onChanged,
}: {
  status: HfTokenStatus | null;
  onChanged: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const storeName = status?.storeName ?? "your OS credential store";

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setDraft("");
      onChanged();
    } catch (e) {
      setError(tauriError(e, fallback));
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    void run(() => saveHfToken(draft), "Could not save the token.");
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-4">
        <div>
          <Label htmlFor="hf-token" className="text-sm">
            Hugging Face token
          </Label>
          <p className="text-xs text-muted-foreground">
            {status?.savedInApp
              ? `Saved in ${storeName}. Paste a new one to replace it.`
              : `Needed for speaker diarization. Stored in ${storeName}, never shown again.`}
          </p>
        </div>
        {status?.savedInApp && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void run(removeHfToken, "Could not remove the token.")}
          >
            Remove
          </Button>
        )}
      </div>
      <form className="flex gap-2" onSubmit={onSubmit}>
        <Input
          id="hf-token"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="hf_…"
          aria-invalid={error !== null}
          className="font-mono text-xs"
        />
        <Button type="submit" size="sm" disabled={busy || draft.trim() === ""}>
          Save
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
