import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

export type MenuItem = { label: string; run: () => void } | "-";

interface MenuProps {
  anchor: HTMLElement;
  items: MenuItem[];
  onClose: () => void;
}

/** A menu under its button. Arrows move, Escape and clicking elsewhere close it. */
export function Menu({ anchor, items, onClose }: MenuProps) {
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const m = menu.current;
    if (!m) return;
    const box = anchor.getBoundingClientRect();
    const left = Math.max(10, Math.min(box.left, innerWidth - m.offsetWidth - 10));
    const under = box.bottom + m.offsetHeight + 16 <= innerHeight;
    m.style.left = `${left}px`;
    m.style.top = `${under ? box.bottom + 8 : Math.max(10, box.top - m.offsetHeight - 8)}px`;
    m.querySelector("button")?.focus({ preventScroll: true });
  }, [anchor]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // Tab goes on from the button the menu came from.
      if (e.key === "Tab") {
        anchor.focus();
        return onClose();
      }
      const buttons = [...(menu.current?.querySelectorAll("button") ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (step) buttons[(at + step + buttons.length) % buttons.length]?.focus();
      else if (e.key === "Escape") {
        anchor.focus();
        onClose();
      } else return;
      e.preventDefault();
    };
    const away = (e: PointerEvent) => {
      const to = e.target as Node;
      if (!menu.current?.contains(to) && !anchor.contains(to)) onClose();
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", away);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div id="menu" role="menu" className="onwall" ref={menu}>
      {items.map((item, i) =>
        item === "-" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: separators have no identity
          <hr key={i} />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            onClick={() => {
              anchor.focus();
              onClose();
              item.run();
            }}
          >
            {item.label}
          </button>
        )
      )}
    </div>,
    document.body
  );
}
