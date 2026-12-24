import { player, usePlayer } from "@/features/transcription/hooks/use-audio-player";
import { formatMs } from "@/lib/types";
import { PauseIcon, PlayIcon } from "./icons";

export function PlayButton() {
  const playing = usePlayer((s) => s.isPlaying);
  return (
    <button type="button" className="pill" onClick={player.toggle}>
      {playing ? <PauseIcon /> : <PlayIcon />}
      {playing ? "Pause" : "Play"}
    </button>
  );
}

const fill = (percent: number) => ({ "--p": `${percent}%` }) as React.CSSProperties;

/** Where the sound is; on the text page also how loud. `length` stands in until it is known. */
export function Player({ length, full }: { length: number; full?: boolean }) {
  const seconds = usePlayer((s) => s.currentTime);
  const total = usePlayer((s) => s.duration) || length;
  const volume = usePlayer((s) => s.volume);
  return (
    <div className="go">
      <input
        id="seek"
        type="range"
        min={0}
        max={total}
        step={0.1}
        value={seconds}
        aria-label="Position"
        style={fill((seconds / total) * 100)}
        onChange={(e) => player.seek(Number(e.target.value))}
      />
      <span id="time">
        {formatMs(seconds * 1000)} of {formatMs(total * 1000)}
      </span>
      {full && (
        <>
          <button
            type="button"
            className="icon"
            aria-label={volume ? "Turn the sound off" : "Turn the sound on"}
            onClick={player.toggleMute}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <path d="M1 6.500h3.200L8.500 3v12l-4.300-3.500H1z" />
              <path
                className="ln"
                d={
                  volume
                    ? "M11.200 6.300a4 4 0 0 1 0 5.400M13.500 4a7.200 7.200 0 0 1 0 10"
                    : "M11.500 6.500l5 5M16.500 6.500l-5 5"
                }
              />
            </svg>
          </button>
          <input
            id="loud"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            aria-label="Loudness"
            style={fill(volume * 100)}
            onChange={(e) => player.setVolume(Number(e.target.value))}
          />
        </>
      )}
    </div>
  );
}
