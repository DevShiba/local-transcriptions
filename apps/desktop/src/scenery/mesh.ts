import { type RGB, rgb } from "./color";
import type { Hex } from "./types";

/** Floats per corner: position 3, normal 3, colour 3, anchor 4, how 4. */
export const STRIDE = 17;

export type P = [number, number, number];
export type Colour = Hex | RGB;

/** What moves, as the prop shader reads it. */
export const Motion = {
  still: 0,
  sails: 1,
  afloat: 2,
  graze: 3,
  fly: 4,
  flame: 5,
  cloth: 6,
} as const;

const known = new Map<Hex, RGB>();
// Every triangle asks for its colour, and there are few colours.
function paint(c: Colour): RGB {
  if (Array.isArray(c)) return c;
  const found = known.get(c);
  if (found) return found;
  const linear = rgb(c);
  known.set(c, linear);
  return linear;
}
export const shade = (c: Colour, k: number): RGB => paint(c).map((v) => v * k) as RGB;

const cross = (a: P, b: P): P => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: P): P => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Collects coloured triangles, each tied to the spot on the ground it stands on. */
export class Mesh {
  // A typed buffer that doubles when full: a place has hundreds of thousands of numbers.
  private out = new Float32Array(STRIDE * 4096);
  private used = 0;
  private anchor: [number, number, number, number] = [0, 0, 0, 0];
  private how: [number, number, number, number] = [0, 0, 0, 0];

  /** Everything added next stands at (x, y, z), turned by `turn`. */
  at(x: number, y: number, z: number, turn = 0): void {
    this.anchor = [x, y, z, turn];
    this.how = [Motion.still, 0, 0, 0];
  }

  /** `a` and `b` belong to the motion: a phase and a height to turn about. */
  moving(motion: number, a = 0, b = 0): void {
    this.how = [motion, a, b, 0];
  }

  tri(a: P, b: P, c: P, colour: Colour, glow = 0): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const wx = c[0] - a[0];
    const wy = c[1] - a[1];
    const wz = c[2] - a[2];
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1;
    const col = paint(colour);
    this.corner(a, nx / l, ny / l, nz / l, col, glow);
    this.corner(b, nx / l, ny / l, nz / l, col, glow);
    this.corner(c, nx / l, ny / l, nz / l, col, glow);
  }

  private corner(p: P, nx: number, ny: number, nz: number, col: RGB, glow: number): void {
    if (this.used + STRIDE > this.out.length) {
      const larger = new Float32Array(this.out.length * 2);
      larger.set(this.out);
      this.out = larger;
    }
    const out = this.out;
    let i = this.used;
    out[i++] = p[0];
    out[i++] = p[1];
    out[i++] = p[2];
    out[i++] = nx;
    out[i++] = ny;
    out[i++] = nz;
    out[i++] = col[0];
    out[i++] = col[1];
    out[i++] = col[2];
    out[i++] = this.anchor[0];
    out[i++] = this.anchor[1];
    out[i++] = this.anchor[2];
    out[i++] = this.anchor[3];
    out[i++] = this.how[0];
    out[i++] = this.how[1];
    out[i++] = this.how[2];
    out[i++] = glow;
    this.used = i;
  }

  /** A triangle whose light runs smoothly over it: each corner has its own normal. */
  private soft(corners: [P, P, P], normals: [P, P, P], colour: Colour): void {
    const col = paint(colour);
    for (let k = 0; k < 3; k++) {
      const n = normals[k];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      this.corner(corners[k], n[0] / l, n[1] / l, n[2] / l, col, 0);
    }
  }

  quad(a: P, b: P, c: P, d: P, colour: Colour, glow = 0): void {
    this.tri(a, b, c, colour, glow);
    this.tri(a, c, d, colour, glow);
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    colour: Colour,
    glow = 0
  ) {
    const p = (i: number, j: number, k: number): P => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0];
    this.quad(p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), colour, glow);
    this.quad(p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), p(0, 0, 1), colour, glow);
    this.quad(p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), p(0, 0, 0), colour, glow);
    this.quad(p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), colour, glow);
    this.quad(p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), colour, glow);
  }

  /** A post, limb or branch from `a` to `b`, `r0` thick at its foot and `r1` at its end. */
  beam(a: P, b: P, r0: number, r1: number, colour: Colour, glow = 0): void {
    const d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d) || 1;
    // Two directions across the beam, from whichever axis it does not run along.
    const up: P = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = unit(cross(d, up));
    const v = unit(cross(d, u));
    const sides = 5;
    const at = (p: P, r: number, i: number): P => {
      const t = (i / sides) * 6.2832;
      const c = Math.cos(t) * r;
      const s = Math.sin(t) * r;
      return [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s];
    };
    for (let i = 0; i < sides; i++) {
      this.quad(at(a, r0, i), at(a, r0, i + 1), at(b, r1, i + 1), at(b, r1, i), colour, glow);
      if (r1 > 0.02) this.tri(b, at(b, r1, i), at(b, r1, i + 1), colour, glow);
    }
  }

  /** A small eight-sided bead: a blossom, a berry, a spot. */
  gem([x, y, z]: P, r: number, colour: Colour, glow = 0): void {
    const ring: P[] = [
      [x + r, y, z],
      [x, y, z + r],
      [x - r, y, z],
      [x, y, z - r],
    ];
    for (let i = 0; i < 4; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % 4];
      this.tri([x, y + r, z], b, a, colour, glow);
      this.tri([x, y - r, z], a, b, colour, glow);
    }
  }

  /** A cone or drum about the upright axis through (cx, cz). */
  round(
    r0: number,
    y0: number,
    r1: number,
    y1: number,
    colour: Colour,
    { glow = 0, sides = 14, cx = 0, cz = 0 } = {}
  ): void {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * 6.2832;
      const b = ((i + 1) / sides) * 6.2832;
      const p = (r: number, y: number, t: number): P => [
        cx + Math.cos(t) * r,
        y,
        cz + Math.sin(t) * r,
      ];
      this.quad(p(r0, y0, a), p(r1, y1, a), p(r1, y1, b), p(r0, y0, b), colour, glow);
    }
  }

  /** A rounded, uneven lump: a stone, a tuft of wool, a head. */
  lump(centre: P, size: P, random: () => number, colour: (up: number) => Colour, jag = 0.28): void {
    const rings = 6;
    const sides = 10;
    const out = (p: P): P => [
      (p[0] - centre[0]) / size[0] ** 2,
      (p[1] - centre[1]) / size[1] ** 2,
      (p[2] - centre[2]) / size[2] ** 2,
    ];
    const face = (a: P, b: P, c: P, col: Colour) =>
      this.soft([a, b, c], [out(a), out(b), out(c)], col);
    const points: P[][] = [];
    for (let j = 0; j <= rings; j++) {
      const lat = (j / rings) * Math.PI - Math.PI / 2;
      const ring: P[] = [];
      for (let i = 0; i < sides; i++) {
        const lon = ((i + (j % 2) * 0.5) / sides) * 6.2832;
        const k = 1 + (random() - 0.5) * 2 * jag * Math.cos(lat);
        ring.push([
          centre[0] + Math.cos(lat) * Math.cos(lon) * size[0] * k,
          centre[1] + Math.sin(lat) * size[1] * (j === 0 || j === rings ? 1 : k),
          centre[2] + Math.cos(lat) * Math.sin(lon) * size[2] * k,
        ]);
      }
      points.push(ring);
    }
    for (let j = 0; j < rings; j++)
      for (let i = 0; i < sides; i++) {
        const n = (i + 1) % sides;
        const c = colour((j + 0.5) / rings);
        if (j > 0) face(points[j][i], points[j + 1][i], points[j][n], c);
        if (j < rings - 1) face(points[j][n], points[j + 1][i], points[j + 1][n], c);
      }
  }

  /** A pitched roof over a house of walls up to `y`, with its two gable walls. */
  roof(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y: number,
    h: number,
    top: Colour,
    wall: Colour,
    o = 0.5
  ) {
    const m = (z0 + z1) / 2;
    this.quad(
      [x0 - o, y - 0.25, z0 - o],
      [x0 - o, y + h, m],
      [x1 + o, y + h, m],
      [x1 + o, y - 0.25, z0 - o],
      top
    );
    this.quad(
      [x1 + o, y - 0.25, z1 + o],
      [x1 + o, y + h, m],
      [x0 - o, y + h, m],
      [x0 - o, y - 0.25, z1 + o],
      shade(top, 0.86)
    );
    // Courses of tile across both slopes, a finger above them.
    for (const t of [0.22, 0.46, 0.7]) {
      const at = (k: number) => y - 0.25 + (h + 0.25) * k + 0.035;
      for (const [edge, s] of [
        [z0 - o, -1],
        [z1 + o, 1],
      ]) {
        const za = edge + (m - edge) * t + s * 0.03;
        const zb = edge + (m - edge) * (t + 0.06) + s * 0.03;
        const course = shade(top, s < 0 ? 0.72 : 0.62);
        this.quad(
          [x0 - o, at(t), za],
          [x0 - o, at(t + 0.06), zb],
          [x1 + o, at(t + 0.06), zb],
          [x1 + o, at(t), za],
          course
        );
      }
    }
    this.tri([x0, y, z1], [x0, y + h - 0.2, m], [x0, y, z0], wall);
    this.tri([x1, y, z0], [x1, y + h - 0.2, m], [x1, y, z1], wall);
    this.box(x0 - o, y + h - 0.12, m - 0.14, x1 + o, y + h + 0.12, m + 0.14, shade(top, 0.6));
  }

  data(): Float32Array {
    return this.out.slice(0, this.used);
  }
}
