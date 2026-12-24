import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect } from "react";
import { useAppStore } from "@/store/app";

const BUTTONS = [
  { label: "Minimize", line: "M1 6h10", run: () => getCurrentWindow().minimize() },
  {
    label: "Maximize",
    line: "M1.500 1.500h9v9h-9z",
    run: () => getCurrentWindow().toggleMaximize(),
  },
  {
    label: "Close window",
    line: "M1 1l10 10M11 1L1 11",
    run: () => getCurrentWindow().close(),
  },
];

/** The window has no frame of its own: these are its buttons. */
export function WindowControls() {
  // Every way of closing comes here: the button above, Alt+F4 and the taskbar. Unsaved changes
  // to a text are asked about first. Otherwise the window is destroyed by the listener, which
  // takes the core:window:allow-destroy permission.
  useEffect(() => {
    const listening = getCurrentWindow().onCloseRequested((e) => {
      const { unsaved, leave } = useAppStore.getState();
      if (!unsaved) return;
      e.preventDefault();
      leave(() => getCurrentWindow().close().catch(console.error));
    });
    return () => {
      listening.then((stop) => stop()).catch(console.error);
    };
  }, []);

  return (
    <div className="win">
      {BUTTONS.map(({ label, line, run }) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          onClick={() => run().catch(console.error)}
        >
          <i>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d={line} />
            </svg>
          </i>
        </button>
      ))}
    </div>
  );
}
