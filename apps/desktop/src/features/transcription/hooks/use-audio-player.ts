import { invoke } from "@tauri-apps/api/core";
import { useEffect, useMemo, useRef, useState } from "react";
import type { TranscriptData } from "@/lib/types";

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

interface UseAudioPlayerResult {
  audioRef: React.RefObject<HTMLAudioElement | null>;
  audioSrc: string | null;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  hasError: boolean;
  volume: number;
  activeSegmentIndex: number;
  seekToMs: (ms: number) => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  changeVolume: (v: number) => void;
  toggleMute: () => void;
  onTimeUpdate: () => void;
  onLoadedMetadata: () => void;
  onPlay: () => void;
  onPause: () => void;
  onEnded: () => void;
  onError: () => void;
}

export function useAudioPlayer(
  audioPath: string | undefined,
  data: TranscriptData | null
): UseAudioPlayerResult {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [volume, setVolume] = useState(1);
  const prevVolumeRef = useRef(1);

  useEffect(() => {
    setAudioSrc(null);
    setHasError(false);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);

    if (!audioPath) return;

    let cancelled = false;

    // WebKitGTK's GStreamer back-end handles <audio> loading independently of
    // Tauri's custom-scheme handler, so we serve files over plain HTTP on a
    // loopback port allocated at startup. The token guards against DNS rebinding.
    getAudioServerConfig()
      .then(({ port, token }) => {
        if (!cancelled) {
          setAudioSrc(
            `http://127.0.0.1:${port}/audio?token=${token}&path=${encodeURIComponent(audioPath)}`
          );
        }
      })
      .catch(() => {
        if (!cancelled) setHasError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [audioPath]);

  const currentTimeMs = currentTime * 1000;
  const activeSegmentIndex = useMemo(() => {
    if (!data || currentTimeMs === 0) return -1;
    return data.segments.findIndex(
      (seg) => currentTimeMs >= seg.start_ms && currentTimeMs < seg.end_ms
    );
  }, [data, currentTimeMs]);

  useEffect(() => {
    if (activeSegmentIndex < 0 || !isPlaying) return;
    document
      .querySelector(`[data-segment-index="${activeSegmentIndex}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeSegmentIndex, isPlaying]);

  function seek(seconds: number) {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = seconds;
    setCurrentTime(seconds);
  }

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) el.pause();
    else el.play();
  }

  function seekToMs(ms: number) {
    seek(ms / 1000);
  }

  function changeVolume(v: number) {
    if (v > 0) prevVolumeRef.current = v;
    setVolume(v);
    if (audioRef.current) audioRef.current.volume = v;
  }

  function toggleMute() {
    const next = volume === 0 ? (prevVolumeRef.current > 0 ? prevVolumeRef.current : 1) : 0;
    if (volume !== 0) prevVolumeRef.current = volume;
    setVolume(next);
    if (audioRef.current) audioRef.current.volume = next;
  }

  return {
    audioRef,
    audioSrc,
    currentTime,
    duration,
    isPlaying,
    hasError,
    volume,
    activeSegmentIndex,
    seekToMs,
    togglePlay,
    seek,
    changeVolume,
    toggleMute,
    onTimeUpdate: () => setCurrentTime(audioRef.current?.currentTime ?? 0),
    onLoadedMetadata: () => setDuration(audioRef.current?.duration ?? 0),
    onPlay: () => setIsPlaying(true),
    onPause: () => setIsPlaying(false),
    onEnded: () => setIsPlaying(false),
    onError: () => setHasError(true),
  };
}
