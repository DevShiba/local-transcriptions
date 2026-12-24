import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface AskProps {
  title: string;
  children?: React.ReactNode;
  yes: string;
  no?: string;
  /** Yes destroys something, so No is the button that waits for Enter. */
  danger?: boolean;
  /** No is the answer put first. */
  safeFirst?: boolean;
  /** Yes cannot be answered yet. */
  blocked?: boolean;
  /** False keeps the question open. */
  onYes: () => unknown;
  onClose: () => void;
}

/** A question in a native dialog over everything. */
export function Ask({
  title,
  children,
  yes,
  no = "Cancel",
  danger,
  safeFirst,
  blocked,
  onYes,
  onClose,
}: AskProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const refuse = useRef<HTMLButtonElement>(null);
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    if (danger) refuse.current?.focus();
  }, [danger]);

  const agree = (
    <button type="submit" className={safeFirst ? "pill line" : "pill"} disabled={blocked}>
      {yes}
    </button>
  );
  const decline = (
    <button type="button" className={safeFirst ? "pill" : "pill line"} ref={refuse} onClick={close}>
      {no}
    </button>
  );

  return createPortal(
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes a modal dialog
    <dialog
      ref={dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const answer = onYes();
          if ((answer instanceof Promise ? await answer : answer) !== false) close();
        }}
      >
        <h2>{title}</h2>
        {children}
        <div className="do">
          {safeFirst ? decline : agree}
          {safeFirst ? agree : decline}
        </div>
      </form>
    </dialog>,
    document.body
  );
}
