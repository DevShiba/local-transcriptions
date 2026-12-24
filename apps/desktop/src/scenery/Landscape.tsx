import { useEffect, useRef, useState } from "react";
import { type Scene, scenery } from "./scenery";
import type { Place } from "./types";

/** The landscape that fills the window, behind everything else. */
export function Landscape({ scene }: { scene: Scene }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const was = useRef<HTMLCanvasElement>(null);
  const [off, setOff] = useState(false);

  useEffect(() => {
    if (!canvas.current || !was.current) return;
    scenery.start(canvas.current, was.current).catch((err) => {
      console.error(err);
      setOff(true);
    });
    return () => scenery.stop();
  }, []);

  useEffect(() => scenery.set(scene), [scene]);

  return (
    <>
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabindex cannot take focus */}
      <canvas id="land" ref={canvas} aria-hidden="true" />
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabindex cannot take focus */}
      <canvas id="was" ref={was} aria-hidden="true" />
      {off && (
        <p id="sorry">
          The landscapes need WebGL 2, which is turned off here. Everything else works.
        </p>
      )}
    </>
  );
}

/** Says when `target` comes into sight and leaves it. Returns what stops the watching. */
function whenSeen(target: Element, tell: (seen: boolean) => void): () => void {
  if (typeof IntersectionObserver === "undefined") {
    tell(true);
    return () => tell(false);
  }
  const watcher = new IntersectionObserver((entries) => {
    const latest = entries[entries.length - 1];
    if (latest) tell(latest.isIntersecting);
  });
  watcher.observe(target);
  return () => {
    watcher.disconnect();
    tell(false);
  };
}

type PictureProps = Omit<React.ComponentProps<"canvas">, "width" | "height"> & {
  place: Place;
  day?: number;
  width?: number;
  height?: number;
};

/** A small picture of one recording's place. */
export function PlacePicture({
  place,
  day = 1,
  width = 296,
  height = 184,
  ...props
}: PictureProps) {
  const into = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const target = into.current;
    if (!target) return;
    // Sizing here ties the size to the drawing: a new size erases the canvas.
    target.width = width;
    target.height = height;
    // Only a picture that can be seen is worth drawing: a long row would hold up the start.
    return whenSeen(target, (seen) =>
      seen ? scenery.picture({ place, day, into: target }) : scenery.forget(target)
    );
  }, [place, day, width, height]);

  // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas without tabindex cannot take focus
  return <canvas ref={into} width={width} height={height} aria-hidden="true" {...props} />;
}
