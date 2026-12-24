import type React from "react";
import { useState } from "react";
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
    <>
      <form className="set" onSubmit={onSubmit}>
        <div>
          <label htmlFor="hf-token">
            <b>Hugging Face key</b>
          </label>
          <span>
            {status?.savedInApp
              ? `Saved in ${storeName}. Paste a new one to replace it.`
              : `Needed once, to download the model above. Stored in ${storeName}, never shown again.`}
          </span>
        </div>
        <span className="join">
          <input
            id="hf-token"
            className="field"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste the key"
            aria-invalid={error !== null}
          />
          <button type="submit" className="tool" disabled={busy || draft.trim() === ""}>
            Save
          </button>
          {status?.savedInApp && (
            <button
              type="button"
              className="tool"
              disabled={busy}
              onClick={() => void run(removeHfToken, "Could not remove the token.")}
            >
              Remove
            </button>
          )}
        </span>
      </form>
      {error && (
        <p role="alert" className="note">
          {error}
        </p>
      )}
    </>
  );
}
