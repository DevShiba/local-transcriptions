import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";

interface AudioServerConfig {
  port: number;
  token: string;
}

// Cached promise — config is fixed for the lifetime of the app process.
let audioConfigPromise: Promise<AudioServerConfig> | null = null;
function getAudioServerConfig(): Promise<AudioServerConfig> {
  if (!audioConfigPromise) {
    audioConfigPromise = invoke<AudioServerConfig>("get_audio_server_config");
  }
  return audioConfigPromise;
}

interface PlayerState {
  /** The sound that is loaded. */
  path: string | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  hasError: boolean;
  volume: number;
}

const still = { currentTime: 0, duration: 0, isPlaying: false, hasError: false };

export const usePlayer = create<PlayerState>(() => ({ path: null, volume: 1, ...still }));

// One sound for the whole app, so it keeps playing between the main screen and the text.
export const audio = new Audio();
audio.preload = "metadata";
// An event queued by the sound just unloaded must not move the next one's position.
audio.ontimeupdate = () => {
  if (audio.getAttribute("src")) usePlayer.setState({ currentTime: audio.currentTime });
};
audio.onloadedmetadata = () => usePlayer.setState({ duration: audio.duration });
audio.onplay = () => usePlayer.setState({ isPlaying: true });
audio.onpause = () => usePlayer.setState({ isPlaying: false });
audio.onended = () => {
  audio.currentTime = 0;
  usePlayer.setState({ isPlaying: false, currentTime: 0 });
};
audio.onerror = () => {
  if (usePlayer.getState().path) usePlayer.setState({ hasError: true });
};

let audible = 1;

export const player = {
  load(path: string | null): void {
    if (usePlayer.getState().path === path) return;
    if (!audio.paused) audio.pause();
    audio.removeAttribute("src");
    usePlayer.setState({ path, ...still });
    if (!path) return;

    // WebKitGTK's GStreamer back-end handles <audio> loading independently of
    // Tauri's custom-scheme handler, so we serve files over plain HTTP on a
    // loopback port allocated at startup. The token guards against DNS rebinding.
    getAudioServerConfig()
      .then(({ port, token }) => {
        if (usePlayer.getState().path === path) {
          audio.src = `http://127.0.0.1:${port}/audio?token=${token}&path=${encodeURIComponent(path)}`;
        }
      })
      .catch(() => usePlayer.setState({ hasError: true }));
  },
  pause(): void {
    if (!audio.paused) audio.pause();
  },
  toggle(): void {
    if (!audio.src) return;
    if (audio.paused) audio.play()?.catch(console.error);
    else audio.pause();
  },
  seek(seconds: number): void {
    audio.currentTime = seconds;
    usePlayer.setState({ currentTime: seconds });
  },
  setVolume(volume: number): void {
    if (volume > 0) audible = volume;
    audio.volume = volume;
    usePlayer.setState({ volume });
  },
  toggleMute(): void {
    player.setVolume(usePlayer.getState().volume === 0 ? audible : 0);
  },
};
