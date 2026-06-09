import { useEffect } from "react";
import { useSettingsStore } from "@/store/settings";

const mq = window.matchMedia("(prefers-color-scheme: dark)");

function applyTheme(theme: string) {
  const dark = theme === "dark" || (theme === "system" && mq.matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function useTheme() {
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    applyTheme(theme);

    if (theme !== "system") return;
    const handler = () => applyTheme("system");
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [theme]);
}
