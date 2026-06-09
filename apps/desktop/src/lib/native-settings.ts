import { LazyStore } from "@tauri-apps/plugin-store";
import type { CopyFormat, PersistedSettings, Theme } from "@/store/settings";

const store = new LazyStore("settings.json");

export async function loadPersistedSettings(): Promise<Partial<PersistedSettings>> {
  const entries = await store.entries<unknown>();
  return Object.fromEntries(entries) as Partial<PersistedSettings>;
}

export async function persistSetting<K extends keyof PersistedSettings>(
  key: K,
  value: PersistedSettings[K]
): Promise<void> {
  await store.set(key, value);
  await store.save();
}

export type { CopyFormat, Theme };
