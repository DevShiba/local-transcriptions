import { render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useAppStore } from "@/store/app";
import { WindowControls } from "./window-controls";

type Handler = (e: { preventDefault: () => void }) => void;
const window_ = vi.hoisted(() => ({
  close: vi.fn(async () => {}),
  onCloseRequested: vi.fn(async (_: Handler) => () => {}),
}));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => window_ }));

/** Alt+F4 or the taskbar's Close: true when the window stays open. */
function askToClose(): boolean {
  const preventDefault = vi.fn();
  window_.onCloseRequested.mock.lastCall?.[0]({ preventDefault });
  return preventDefault.mock.calls.length > 0;
}

beforeEach(() => {
  window_.close.mockClear();
  useAppStore.setState({ unsaved: false, leaving: null });
  render(<WindowControls />);
});

it("lets the window close when nothing would be lost", () => {
  expect(window_.onCloseRequested).toHaveBeenCalled();
  expect(askToClose()).toBe(false);
});

it("keeps it open and asks first when changes are not saved, then closes", () => {
  useAppStore.setState({ unsaved: true });
  expect(askToClose()).toBe(true);
  const { leaving } = useAppStore.getState();
  expect(window_.close).not.toHaveBeenCalled();

  // What answering Leave does.
  useAppStore.setState({ unsaved: false, leaving: null });
  leaving?.();
  expect(window_.close).toHaveBeenCalledOnce();
});
