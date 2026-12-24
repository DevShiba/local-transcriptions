import type { TranscriptSegment } from "@/lib/types";
import { bytes, clamp, type RGB } from "./color";
import { Renderer } from "./renderer";
import type { Frame, Place } from "./types";
import { swell } from "./voice";

/** How light a place is before anything of its recording is written. */
export const NIGHT = 0.04;

export type Movement = "always" | "busy" | "never";
export type PageColour = "sky" | "light" | "dark";

/** Everything the picture depends on. The screens describe it; the picture follows. */
export interface Scene {
  place: Place;
  /** 0 is night, 1 is the place's own hour. */
  day: number;
  /** What is being heard, asked every frame; null when nothing plays. */
  voice: () => { segments: TranscriptSegment[]; ms: number } | null;
  /** Something is being transcribed, written or translated. */
  busy: boolean;
  /** The view is behind something that hides it, so it can rest. */
  covered: boolean;
  movement: Movement;
  page: PageColour;
  /** How much of the window's width the open page takes, 0 to 1. */
  beside: () => number;
  /** Height in CSS pixels of the bar along the bottom. */
  shelf: number;
}

export interface Shot {
  place: Place;
  into: HTMLCanvasElement;
  day: number;
}

const css = (c: RGB) => `rgb(${c.map(Math.round).join(" ")})`;
const tint = (a: RGB, b: RGB, t: number) => a.map((x, i) => x + (b[i] - x) * t) as RGB;

/** The words and the controls take their colours from the place. */
export function dress(place: Place, day: number, page: PageColour): void {
  const night = day < 0.32;
  const dawn = !night && day < 0.7;
  const dark = page === "dark" || (page === "sky" && night);
  const ground = bytes(place.grassA);
  const horizon = bytes(place.horizon);
  const deep: RGB = night ? [10, 16, 32] : tint([5, 6, 10], ground, 0.24);
  const vars = {
    ink: night ? "#ffffff" : dawn ? "#0b0f22" : place.ink,
    sky: night ? "#1c2850" : dawn ? "#e3b9c0" : place.horizon,
    top: place.zenith,
    low: place.horizon,
    deep: css(deep),
    deepink: "#f8f4ea",
    mark: place.accent,
    markink: "#15120e",
    page: css(dark ? tint(deep, [18, 18, 24], 0.45) : tint(horizon, [255, 255, 255], 0.84)),
    pageink: css(dark ? tint(horizon, [255, 255, 255], 0.85) : tint(ground, [12, 12, 16], 0.82)),
    skyscheme: night ? "dark" : "light",
    pagescheme: dark ? "dark" : "light",
  };
  for (const [name, value] of Object.entries(vars))
    document.documentElement.style.setProperty(`--${name}`, value);
}

export class Scenery {
  private canvas!: HTMLCanvasElement;
  private was!: HTMLCanvasElement;
  private run = 0;
  private readonly kept = new WeakMap<Place, Map<string, HTMLCanvasElement>>();
  private renderer: Renderer | null = null;
  private scene: Scene | null = null;
  private shown: Place | null = null;
  private day = 1;
  private dressed = "";
  private mist = 0;
  private change: { to: Place; day: number; t: number; met: boolean } | null = null;
  private voice = 0;
  private lastVoice: ReturnType<Scene["voice"]> = null;
  private time = 20;
  private right = 0;
  private scale = 1;
  private last = 0;
  private tick = 0;
  private slow = 0;
  private odd = false;
  private dirty = true;
  private frameId = 0;
  /** The window has had its picture, so small ones may take their turn. */
  private painted = false;
  private shots: Shot[] = [];
  private readonly hist = new Float32Array(48);
  private readonly eye: [number, number] = [0, 0];
  private readonly look: [number, number] = [0, 0];

  /** Compiles the drawing code and starts drawing. Rejects where WebGL 2 is not available. */
  async start(canvas: HTMLCanvasElement, was: HTMLCanvasElement): Promise<void> {
    const run = ++this.run;
    this.canvas = canvas;
    this.was = was;
    addEventListener("pointermove", this.pointer, { passive: true });
    addEventListener("resize", this.resize);
    // The words are on screen before the heavy work starts.
    await new Promise((r) => setTimeout(r, 60));
    if (run !== this.run) return;
    this.canvas.addEventListener("webglcontextlost", this.lost);
    this.canvas.addEventListener("webglcontextrestored", this.restored);
    await this.compile();
    // The first ground is made ready over a few frames, so the picture fades in without a stall.
    while (run === this.run && !this.prepared()) await new Promise((r) => requestAnimationFrame(r));
    if (run !== this.run) return;
    this.frameId = requestAnimationFrame(this.frame);
    this.canvas.classList.add("in");
  }

  private prepared(): boolean {
    const frame = this.renderer && this.compose();
    return !frame || !!this.renderer?.prepare(frame);
  }

  stop(): void {
    this.run++;
    cancelAnimationFrame(this.frameId);
    removeEventListener("pointermove", this.pointer);
    removeEventListener("resize", this.resize);
    this.canvas?.removeEventListener("webglcontextlost", this.lost);
    this.canvas?.removeEventListener("webglcontextrestored", this.restored);
    this.renderer = null;
  }

  private async compile(): Promise<void> {
    const renderer = new Renderer(this.canvas);
    await renderer.ready();
    this.renderer = renderer;
    this.painted = false;
    this.resizeCanvas();
    this.dirty = true;
  }

  /** A graphics driver that restarts takes the drawing code with it; it is rebuilt when it is back. */
  private readonly lost = (e: Event) => {
    e.preventDefault();
    this.renderer = null;
  };

  private readonly restored = () => {
    this.compile().catch((err) => console.error(err));
  };

  /** Takes a new description of what should be shown. Another place comes through mist. */
  set(scene: Scene): void {
    this.scene = scene;
    this.dirty = true;
    const change = this.change;
    if (change && !change.met) {
      Object.assign(change, { to: scene.place, day: scene.day });
    } else if (this.shown === scene.place || !this.shown || this.calm() || !this.renderer) {
      if (this.shown !== scene.place) Object.assign(this, { change: null, mist: 0 });
      this.shown = scene.place;
      this.day = scene.day;
    } else {
      this.change = { to: scene.place, day: scene.day, t: this.mist * 0.65, met: false };
    }
    this.redress();
  }

  /**
   * Draws a small picture of a place into a canvas, at once if it was drawn before, else when
   * there is a moment for it.
   */
  picture(shot: Shot): void {
    this.forget(shot.into);
    const kept = this.kept.get(shot.place)?.get(shotKey(shot));
    if (kept) shot.into.getContext("2d")?.drawImage(kept, 0, 0);
    else this.shots.push(shot);
  }

  /** A canvas that left the screen needs no picture any more. */
  forget(into: HTMLCanvasElement): void {
    this.shots = this.shots.filter((s) => s.into !== into);
  }

  private calm(): boolean {
    return (
      this.scene?.movement === "never" || matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  private redress(): void {
    if (!this.shown || !this.scene) return;
    const night = this.day < 0.32 ? 0 : this.day < 0.7 ? 1 : 2;
    const key = `${this.shown.seed}:${this.shown.kind}:${night}:${this.scene.page}`;
    if (key === this.dressed) return;
    this.dressed = key;
    dress(this.shown, this.day, this.scene.page);
  }

  private readonly pointer = (e: PointerEvent) => {
    this.look[0] = (e.clientX / innerWidth) * 2 - 1;
    this.look[1] = 1 - (e.clientY / innerHeight) * 2;
  };

  private readonly resize = () => {
    this.resizeCanvas();
    this.dirty = true;
  };

  private resizeCanvas(): void {
    const d = Math.min(devicePixelRatio || 1, 1.5) * this.scale;
    this.renderer?.size(Math.round(innerWidth * d), Math.round(innerHeight * d));
  }

  private paint(): void {
    const frame = this.renderer && this.compose();
    if (!frame) return;
    this.painted = true;
    this.renderer?.draw(frame);
  }

  /** What the window shows now. */
  private compose(): Frame | null {
    const { scene, shown: place } = this;
    if (!scene || !place) return null;
    const said = this.lastVoice;
    for (let k = 0; k < this.hist.length; k++)
      this.hist[k] =
        this.voice < 0.01 || !said?.segments.length
          ? 0
          : swell(said.segments, said.ms - k * 150) * this.voice;
    const flight = (this.time % 64) / 26;
    const birds = !(
      scene.busy ||
      flight > 1 ||
      place.kind === 4 ||
      place.haze > 0.01 ||
      this.day < 0.6
    );
    const shelf = scene.shelf / innerHeight;
    return {
      place,
      day: this.day,
      time: this.time,
      hist: this.hist,
      wind: scene.busy ? 0.34 : 0.2,
      eye: this.eye,
      mist: this.mist,
      flock: birds ? flight : -1,
      // A page on the right leaves less window: the view moves over so the place stays in sight.
      shift: -clamp(this.right + place.focus, 0, 2 * this.right),
      zoom: 3 * (1 - shelf * 0.95),
      horizon: -0.3 * (1 - shelf) + shelf * 0.92,
    };
  }

  private readonly frame = (now: number) => {
    this.frameId = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0);
    // How long the screen really took between two frames, whether or not one is painted now.
    const interval = (now - this.tick) / 1000;
    this.tick = now;
    const scene = this.scene;
    if (document.hidden || !scene) {
      this.last = now;
      return;
    }
    const said = scene.voice();
    if (said) this.lastVoice = said;
    const lively = !!said || scene.busy || this.voice > 0.01 || !!this.change;
    this.odd = !this.odd;
    // At rest the picture moves gently: half the frames are enough.
    if (!lively && this.odd && dt < 0.03 && !this.shots.length) return;
    this.last = now;

    this.voice += ((said ? 1 : 0) - this.voice) * Math.min(1, dt * 2.4);
    if (this.voice < 0.002) this.voice = 0;
    const gap = scene.beside() - this.right;
    this.right =
      this.calm() || Math.abs(gap) < 0.002
        ? this.right + gap
        : this.right + gap * Math.min(1, dt * 5);
    const moving = !this.calm() && !scene.covered && (scene.movement === "always" || lively);
    if (moving) {
      this.time += dt;
      for (const i of [0, 1]) this.eye[i] += (this.look[i] - this.eye[i]) * Math.min(1, dt * 1.6);
    }
    this.crossfade(dt);
    if (this.painted && this.shots.length) this.shoot();
    if (!moving && !this.change && Math.abs(gap) < 0.002 && !this.dirty) return;
    this.dirty = false;
    this.paint();

    if (interval > 0.024 && interval < 0.1) this.slow++;
    else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 40 && this.scale > 0.55 && moving) {
      this.scale *= 0.84;
      this.slow = 0;
      this.resizeCanvas();
    }
  };

  /** Mist closes over the old place and opens on the new one. */
  private crossfade(dt: number): void {
    const change = this.change;
    if (!change) return;
    change.t += dt;
    if (!change.met) {
      this.mist = clamp(change.t / 0.65) ** 1.5;
      if (change.t >= 0.65) this.meet(change);
      return;
    }
    this.mist = (1 - clamp((change.t - 0.7) / 1.25)) ** 1.7;
    if (change.t > 1.95) {
      this.mist = 0;
      this.change = null;
    }
  }

  private meet(change: NonNullable<Scenery["change"]>): void {
    this.was.width = this.canvas.width;
    this.was.height = this.canvas.height;
    this.paint();
    this.was.getContext("2d")?.drawImage(this.canvas, 0, 0);
    this.was.classList.remove("go");
    void this.was.offsetWidth;
    this.was.classList.add("go");
    this.shown = change.to;
    this.day = change.day;
    change.met = true;
    this.redress();
  }

  /**
   * One small picture at a time, drawn by the same code as the window. Its ground is worked out
   * over later frames, so the window never stops to wait for it.
   */
  private shoot(): void {
    const renderer = this.renderer;
    const shot = this.shots[0];
    if (!shot || !renderer) return;
    const { place, into, day } = shot;
    // Drawn larger than shown, but it borrows a corner of the window's canvas, so it has to fit there.
    const fit = Math.min(1.4, this.canvas.width / into.width, this.canvas.height / into.height);
    const width = Math.round(into.width * fit);
    const height = Math.round(into.height * fit);
    const frame: Frame = {
      place,
      day,
      time: 20,
      wind: 0.2,
      zoom: 2.7,
      horizon: -0.24,
      shift: place.kind === 0 ? -0.42 : -0.3,
      calm: 0,
      small: true,
      brush: 0.6,
    };
    if (!renderer.prepare(frame, { width, height })) return;
    this.shots.shift();
    renderer.picture(frame, width, height);
    const top = this.canvas.height - height;
    into
      .getContext("2d")
      ?.drawImage(this.canvas, 0, top, width, height, 0, 0, into.width, into.height);
    this.keep(shot);
    // The window is drawn over that corner again before the screen sees it.
    this.dirty = true;
  }

  private keep(shot: Shot): void {
    const copy = document.createElement("canvas");
    copy.width = shot.into.width;
    copy.height = shot.into.height;
    copy.getContext("2d")?.drawImage(shot.into, 0, 0);
    const of = this.kept.get(shot.place) ?? new Map<string, HTMLCanvasElement>();
    this.kept.set(shot.place, of.set(shotKey(shot), copy));
  }
}

const shotKey = ({ day, into }: Shot) => `${day}:${into.width}x${into.height}`;

/** The one picture behind the app. */
export const scenery = new Scenery();
