import { GH, GW } from "./shaders/common";

// The same grid as the GLSL one: fine near the eye, coarse far away.
const ZN = 1.2;
const ZA = 20;
const ZK = 5.5645;

/** The ground's height anywhere in view, read back from the shape the shaders drew. */
export class Ground {
  /** @param texels RGBA floats of the shape texture; red is the height. */
  constructor(private readonly texels: Float32Array) {}

  height(x: number, z: number): number {
    const u = Math.max(0, Math.min(1, (x / (z * 1.32 + 3)) * 0.5 + 0.5)) * (GW - 1);
    const v = Math.max(0, Math.min(1, Math.log(Math.max(z - ZN, 0) / ZA + 1) / ZK)) * (GH - 1);
    const i = Math.min(Math.floor(u), GW - 2);
    const j = Math.min(Math.floor(v), GH - 2);
    const at = (a: number, b: number) => this.texels[(b * GW + a) * 4];
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * (u - i);
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (u - i);
    return top + (bottom - top) * (v - j);
  }

  /** How much the height changes within `r` metres. */
  rough(x: number, z: number, r: number): number {
    const here = this.height(x, z);
    return Math.max(
      Math.abs(this.height(x + r, z) - here),
      Math.abs(this.height(x - r, z) - here),
      Math.abs(this.height(x, z + r) - here),
      Math.abs(this.height(x, z - r) - here)
    );
  }

  /** The nearest spot to (x, z), looking in widening rings, that `fits`. */
  near(
    x: number,
    z: number,
    fits: (x: number, z: number) => boolean,
    reach = 60
  ): [number, number] | null {
    if (fits(x, z)) return [x, z];
    for (let r = 2; r <= reach; r += 2)
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const px = x + Math.cos(a) * r;
        const pz = z + Math.sin(a) * r;
        if (pz > 3 && Math.abs(px) < pz * 0.62 && fits(px, pz)) return [px, pz];
      }
    return null;
  }
}

/**
 * A track from just in front of the viewer to where people live. The shaders draw it with the
 * same curve: x = from + (to - from) * smoothstep(3, end, z) + wave * sin(z * turns).
 */
export interface Track {
  from: number;
  to: number;
  wave: number;
  turns: number;
  end: number;
}

export function trackX(t: Track, z: number): number {
  const s = Math.max(0, Math.min(1, (z - 3) / (t.end - 3)));
  return t.from + (t.to - t.from) * s * s * (3 - 2 * s) + t.wave * Math.sin(z * t.turns);
}
