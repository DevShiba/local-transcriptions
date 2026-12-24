import type { PropName } from "./props";

export type Hex = `#${string}`;

/** 0 lake, 1 coast, 2 forest hills, 3 fields, 4 dunes. */
export type Kind = 0 | 1 | 2 | 3 | 4;

export type ThingName =
  | "cabin"
  | "farm"
  | "white"
  | "chapel"
  | "mill"
  | "light"
  | "boat"
  | "sail"
  | "bale"
  | "tent"
  | PropName;

/** What to build and roughly where: [name, metres right, metres ahead, turn in radians]. */
export type Thing = [ThingName, number, number, number?];

/** One landscape: which kind of land, its light and its colours. */
export interface Place {
  kind: Kind;
  seed: number;
  /** Where the subject sits, so it stays in sight when a page covers the right side. */
  focus: number;
  /** [degrees to the right of the view, degrees up]. */
  sun: [number, number];
  accent: Hex;
  ink: Hex;
  zenith: Hex;
  horizon: Hex;
  fog: Hex;
  glow: Hex;
  ambient: Hex;
  sunlight: Hex;
  cloudA: Hex;
  cloudB: Hex;
  grassA: Hex;
  grassB: Hex;
  rock: Hex;
  soil: Hex;
  clouds: number;
  haze: number;
  water?: number;
  tall?: number;
  trees?: number;
  treeA?: Hex;
  treeB?: Hex;
  cropA?: Hex;
  cropB?: Hex;
  flowerA?: Hex;
  flowerB?: Hex;
  deep?: Hex;
  shallow?: Hex;
  leaf?: number;
  grass?: number;
  bloom?: number;
  snow?: number;
  chop?: number;
  ice?: number;
  fogH?: number;
  power?: number;
  shine?: number;
  shade?: number;
  exposure?: number;
  things?: Thing[];
  /** What falls through the air. */
  fall?: "snow" | "leaves" | "petals";
}

export interface Frame {
  place: Place;
  /** 0 is night, 1 is the place's own hour. */
  day: number;
  time: number;
  /** How hard the voice blew, newest first; negative for the second voice. */
  hist?: Float32Array;
  wind: number;
  eye?: [number, number];
  zoom: number;
  horizon: number;
  shift: number;
  mist?: number;
  /** Where the birds are on their way across, or -1 for none. */
  flock?: number;
  brush?: number;
  calm?: number;
  small?: boolean;
}
