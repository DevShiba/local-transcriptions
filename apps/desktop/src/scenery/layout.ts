import { blend, type RGB, rgb } from "./color";
import { type Ground, type Track, trackX } from "./ground";
import { Mesh, type P } from "./mesh";
import { AFLOAT, ALOFT, SHALLOWS } from "./props";
import { boulder, build, fence, jetty, log, sheep, wall } from "./things";
import type { Hex, Place, ThingName } from "./types";

/** Floats per plant: foot 3, height, width, card, stiffness, leaf colour 3, blossom colour 3. */
export const PLANT = 13;
export const MAX_SHADOWS = 48;
export const MAX_CHIMNEYS = 4;

const CARD = { bush: 8, reeds: 9, spikes: 10, birch: 11 } as const;

/** Everything that stands on one place's ground. */
export interface Layout {
  mesh: Float32Array;
  plants: Float32Array;
  /** x, z, radius, darkness. */
  shadows: Float32Array;
  /** x, y, z, 1 when there is a chimney there. */
  chimneys: Float32Array;
  track: Track;
}

export function seeded(seed: number): () => number {
  let a = Math.floor(seed * 100003) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WIDE = new Set(["hives", "cart", "pool", "camel"]);
const HOMES = new Set(["cabin", "farm", "white", "chapel", "mill", "light", "tent"]);

export function layout(place: Place, ground: Ground): Layout {
  return new Builder(place, ground).all();
}

class Builder {
  private readonly random: () => number;
  private readonly mesh = new Mesh();
  private readonly plants: number[] = [];
  private readonly shadows: [number, number, number, number][] = [];
  private readonly chimneys: P[] = [];
  private readonly homes: [number, number, number][] = [];
  /** Everything with a footprint, so that nothing grows or stands inside it. */
  private readonly taken: [number, number, number][] = [];
  private readonly water: number;
  private readonly winter: boolean;
  private readonly track: Track;

  constructor(
    private readonly place: Place,
    private readonly ground: Ground
  ) {
    this.random = seeded(place.seed);
    this.water = place.water ?? -999;
    this.winter = (place.snow ?? 520) < -50;
    this.track = this.layTrack();
  }

  all(): Layout {
    this.people();
    this.shore();
    this.borders();
    this.verge();
    this.flock();
    this.stones();
    this.woods();
    this.foreground();
    return {
      mesh: this.mesh.data(),
      plants: new Float32Array(this.plants),
      shadows: this.packShadows(),
      chimneys: this.packChimneys(),
      track: this.track,
    };
  }

  private between(a: number, b: number): number {
    return a + (b - a) * this.random();
  }

  private dry(x: number, z: number, above = 0.4): boolean {
    return this.ground.height(x, z) > this.water + above;
  }

  private onTrack(x: number, z: number, margin: number): boolean {
    return z < this.track.end + 2 && Math.abs(x - trackX(this.track, z)) < margin;
  }

  private inUse(x: number, z: number, margin: number): boolean {
    return this.taken.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r + margin);
  }

  private free(x: number, z: number, margin = 1.2): boolean {
    return !this.onTrack(x, z, margin) && !this.inUse(x, z, margin);
  }

  /** The track ends at the first thing people live in, or runs off towards the far ground. */
  private layTrack(): Track {
    const home = this.place.things?.find(([name]) => HOMES.has(name));
    const end = home ? Math.max(20, home[2] - 6) : this.between(70, 120);
    const goal = home ? home[1] - 2 : this.between(-22, 22);
    const wave = this.between(0.7, 1.8);
    const turns = this.between(0.08, 0.15);
    return {
      from: this.between(-3.5, 1.5),
      to: goal - wave * Math.sin(end * turns),
      wave,
      turns,
      end,
    };
  }

  /** Houses, boats and the rest of what the place asks for, each on ground that would take it. */
  private people(): void {
    for (const [name, wantX, wantZ, turn = 0] of this.place.things ?? []) {
      const spot = this.spot(name, wantX, wantZ);
      if (!spot) continue;
      const [x, z] = spot;
      const floats = name === "boat" || name === "sail" || AFLOAT.has(name);
      const aloft = ALOFT[name];
      let y = this.ground.height(x, z) - 0.1;
      // Height is counted from the viewer's own ground where the land below has dropped away.
      if (aloft !== undefined) y = Math.max(0, y) + aloft;
      else if (floats || SHALLOWS.has(name)) y = this.water;
      this.mesh.at(x, y, z, turn);
      const { radius, chimney } = build(name, this.mesh, this.random, this.winter);
      if (radius > 0) {
        this.shadows.push([x, z, radius, 0.45]);
        this.taken.push([x, z, radius]);
      }
      if (chimney) this.chimneys.push(this.world(chimney, x, y, z, turn));
      if (HOMES.has(name)) this.homes.push([x, z, radius]);
      if (name === "pool") this.oasis(x, z);
    }
  }

  /**
   * The nearest ground to the wanted spot that would take this thing, somewhere it can be seen
   * from if there is such a spot near by.
   */
  private spot(name: ThingName, x: number, z: number): [number, number] | null {
    if (ALOFT[name] !== undefined) return [x, z];
    const depth = (px: number, pz: number) => this.water - this.ground.height(px, pz);
    const afloat = name === "boat" || name === "sail" || AFLOAT.has(name);
    const takes = (px: number, pz: number) => {
      if (name === "ducks" || name === "lilies") return depth(px, pz) > 0.35;
      if (afloat) return depth(px, pz) > 1;
      if (SHALLOWS.has(name)) return depth(px, pz) > 0.05 && depth(px, pz) < 0.7;
      if (this.onTrack(px, pz, WIDE.has(name) ? 3.6 : 1.3)) return false;
      return this.dry(px, pz, 0.8) && this.ground.rough(px, pz, 4) < (HOMES.has(name) ? 1.7 : 1.1);
    };
    const seen = (px: number, pz: number) =>
      takes(px, pz) &&
      this.inSight(px, pz, afloat || SHALLOWS.has(name) ? this.water : this.ground.height(px, pz));
    return this.ground.near(x, z, seen, 18) ?? this.ground.near(x, z, takes);
  }

  /** Whether the foot of something standing at (x, y, z) shows over the land in front of it. */
  private inSight(x: number, z: number, y: number): boolean {
    for (let k = 1; k < 24; k++) {
      const t = k / 24;
      if (z * t < 4) continue;
      // The eye is 1.75 m up; grass stands a little above the ground in between.
      const line = 1.75 + (y + 0.6 - 1.75) * t;
      if (this.ground.height(x * t, z * t) + 0.3 > line) return false;
    }
    return true;
  }

  /** Reeds and green grass round a pool in the sand. */
  private oasis(x: number, z: number): void {
    const leaf = rgb("#6f8a34");
    const tip = rgb("#b7a54e");
    for (let i = 0; i < 90; i++) {
      const a = this.between(0, 6.28);
      const out = this.between(1, 1.35);
      const px = x + Math.cos(a) * 7.6 * out;
      const pz = z + Math.sin(a) * 4.8 * out;
      const h = this.between(0.5, 1.6);
      this.plant(px, this.ground.height(px, pz) - 0.1, pz, h, h * 0.6, CARD.reeds, 0.8, leaf, tip);
    }
  }

  /** Small stones along both edges of the track. */
  private verge(): void {
    if (this.winter || this.place.kind === 4) return;
    for (let i = 0; i < 70; i++) {
      const z = this.between(5, Math.min(48, this.track.end));
      const x = trackX(this.track, z) + (i % 2 ? 1 : -1) * this.between(1.5, 2.3);
      if (this.dry(x, z) && !this.inUse(x, z, 0.4))
        this.stone(x, z, this.between(0.05, 0.17), false);
    }
  }

  private world([px, py, pz]: P, x: number, y: number, z: number, turn: number): P {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    return [x + c * px - s * pz, y + py, z + s * px + c * pz];
  }

  /** Where land meets still water there are reeds and stones, and a jetty by the house. */
  private shore(): void {
    if (this.place.kind !== 0) return;
    const reed = rgb(this.winter ? "#b7a579" : "#7d8438");
    const tip = rgb(this.winter ? "#8d6b45" : "#b08a46");
    for (let k = 0; k < 90; k++) {
      const x = this.between(-55, 55);
      const edge = this.firstWater(x, 22, x, 120);
      if (!edge || !this.free(edge[0], edge[1], 3)) continue;
      const many = 2 + Math.floor(this.random() * 6);
      for (let i = 0; i < many; i++) {
        const px = edge[0] + this.between(-1.6, 1.6);
        const pz = edge[1] + this.between(-0.8, 1.4);
        // Reeds stand in the shallows, not in deep water.
        if (this.ground.height(px, pz) < this.water - 0.8) continue;
        const h = this.between(0.7, 1.7);
        this.plant(
          px,
          Math.max(this.water, this.ground.height(px, pz)) - 0.1,
          pz,
          h,
          h * 0.6,
          CARD.reeds,
          0.7,
          reed,
          tip
        );
      }
    }
    this.landing();
  }

  /** Walking from (x0, z0) towards (x1, z1), the first point under water. */
  private firstWater(x0: number, z0: number, x1: number, z1: number): [number, number] | null {
    const steps = 140;
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const z = z0 + ((z1 - z0) * i) / steps;
      if (this.ground.height(x, z) < this.water) return [x, z];
    }
    return null;
  }

  private landing(): void {
    const home = this.homes[0];
    if (!home) return;
    const [hx, hz, r] = home;
    for (const turn of [Math.PI, Math.PI * 0.82, Math.PI * 1.15, Math.PI * 0.65]) {
      const dx = Math.cos(turn);
      const dz = Math.sin(turn);
      const edge = this.firstWater(hx + dx * r, hz + dz * r, hx + dx * 34, hz + dz * 34);
      if (!edge) continue;
      const x = edge[0] - dx * 1.6;
      const z = edge[1] - dz * 1.6;
      this.mesh.at(x, this.water, z, turn);
      jetty(this.mesh, 11, this.random);
      this.shadows.push([x, z, 1.6, 0.3]);
      this.mesh.at(x + dx * 10.4 - dz * 0.8, this.water + 0.5, z + dz * 10.4 + dx * 0.8, turn);
      build("lamp", this.mesh, this.random);
      if (!this.place.ice) {
        this.mesh.at(x + dx * 8 - dz * 1.9, this.water, z + dz * 8 + dx * 1.9, turn + 0.15);
        build("boat", this.mesh, this.random);
      }
      return;
    }
  }

  /** Walls between fields, a fence along a coast path, a few posts by a house. */
  private borders(): void {
    const { kind } = this.place;
    if (kind === 4 || kind === 0) return;
    const stone = this.place.rock;
    const along = (side: number, z0: number, z1: number) => {
      for (let z = z0; z < z1; z += 1.7) {
        const x = trackX(this.track, z) + side;
        const nx = trackX(this.track, z + 1.7) + side;
        if (!this.dry(x, z, 0.6) || this.inUse(x, z, 2)) continue;
        const rise = this.ground.height(nx, z + 1.7) - this.ground.height(x, z);
        this.mesh.at(x, this.ground.height(x, z) - 0.05, z, Math.atan2(1.7, nx - x));
        fence(this.mesh, Math.hypot(nx - x, 1.7), rise, this.random);
      }
    };
    const side = this.random() < 0.5 ? -1 : 1;
    if (kind === 3) {
      for (const z of [this.between(19, 27), this.between(48, 66)])
        this.across(z, 1.6, (length, rise) => wall(this.mesh, length, rise, this.random, stone));
    } else if (kind === 1)
      this.across(this.between(17, 30), 2.2, (length, rise) =>
        fence(this.mesh, length, rise, this.random)
      );
    else along(side * 2.8, Math.max(14, this.track.end - 26), this.track.end - 4);
  }

  /** A wall or a fence running across the land, open where the track passes. */
  private across(z0: number, step: number, part: (length: number, rise: number) => void): void {
    const slope = this.between(-0.25, 0.25);
    for (let x = -z0 * 0.8; x < z0 * 0.8; x += step) {
      const z = z0 + x * slope;
      if (this.onTrack(x, z, 2.2) || this.onTrack(x + step, z + step * slope, 2.2)) continue;
      if (!this.dry(x, z, 0.6) || this.inUse(x, z, 3)) continue;
      const rise = this.ground.height(x + step, z + step * slope) - this.ground.height(x, z);
      this.mesh.at(x, this.ground.height(x, z) - 0.05, z, Math.atan(slope));
      part(step * Math.hypot(1, slope), rise);
    }
  }

  private flock(): void {
    const { kind } = this.place;
    if (this.winter || (kind !== 3 && kind !== 1)) return;
    const cx = this.between(8, 24) * (this.random() < 0.5 ? -1 : 1);
    const cz = this.between(28, 52);
    for (let i = 0; i < 9; i++) {
      const x = cx + this.between(-8, 8);
      const z = cz + this.between(-7, 7);
      if (!this.dry(x, z, 0.8) || !this.free(x, z, 1.5) || this.ground.rough(x, z, 1) > 0.7)
        continue;
      this.mesh.at(x, this.ground.height(x, z) - 0.03, z, this.between(0, 6.28));
      sheep(this.mesh, this.random);
      this.shadows.push([x, z, 0.8, 0.4]);
    }
  }

  private stone(x: number, z: number, r: number, shadow: boolean): void {
    const cap: Hex | null = this.winter ? "#e9eef8" : this.place.kind === 4 ? null : "#6f8036";
    this.mesh.at(x, this.ground.height(x, z), z, this.between(0, 6.28));
    boulder(this.mesh, r, this.random, this.place.rock, cap);
    if (shadow) this.shadows.push([x, z, r * 1.5, 0.45]);
  }

  private stones(): void {
    const dunes = this.place.kind === 4;
    // A group of boulders near the viewer, on the side the track leaves free.
    const side = trackX(this.track, 10) > 0 ? -1 : 1;
    const cx = side * this.between(4.2, 6);
    const cz = this.between(9, 13);
    for (let i = 0; i < 5; i++) {
      const x = cx + this.between(-1.8, 1.8);
      const z = cz + this.between(-1.4, 1.8);
      if (this.dry(x, z) && this.free(x, z))
        this.stone(x, z, this.between(0.2, i ? 0.45 : 0.68), i < 3);
    }
    for (let i = 0; i < (dunes ? 40 : 90); i++) {
      const z = this.between(6, 90);
      const x = this.between(-0.6, 0.6) * z;
      if (this.dry(x, z) && this.free(x, z)) this.stone(x, z, this.between(0.08, 0.4), false);
    }
    if (this.water < -900) return;
    for (let i = 0; i < 220; i++) {
      const z = this.between(20, 160);
      const x = this.between(-0.55, 0.55) * z;
      const depth = this.water - this.ground.height(x, z);
      if (depth > -0.5 && depth < 0.7 && this.free(x, z, 2))
        this.stone(x, z, this.between(0.2, 1.1), false);
    }
  }

  private plant(
    x: number,
    y: number,
    z: number,
    height: number,
    width: number,
    card: number,
    stiff: number,
    leaf: RGB,
    blossom: RGB
  ): void {
    this.plants.push(x, y, z, height, width, card, stiff, ...leaf, ...blossom);
  }

  /** A plant rooted in the ground at (x, z), if the ground there is dry and unused. */
  private root(
    x: number,
    z: number,
    height: number,
    wide: number,
    card: number,
    stiff: number,
    leaf: RGB,
    blossom: RGB,
    margin = 1.2
  ): boolean {
    if (!this.dry(x, z, 0.5) || !this.free(x, z, margin) || this.ground.rough(x, z, 1) > 1)
      return false;
    this.plant(
      x,
      this.ground.height(x, z) - 0.12,
      z,
      height,
      height * wide,
      card,
      stiff,
      leaf,
      blossom
    );
    return true;
  }

  /** Bushes in thickets, birches by the water and the houses. */
  private woods(): void {
    const { kind, treeA = "#26381f", treeB = "#4c5c28" } = this.place;
    const dunes = kind === 4;
    const thickets = [34, 40, 90, 60, 14][kind];
    for (let k = 0; k < thickets; k++) {
      const z = this.between(14, 170);
      const cx = this.between(-0.6, 0.6) * z;
      const tone = this.random();
      const leaf = dunes ? rgb("#8a7436") : blend(rgb(treeA), rgb(treeB), tone);
      const bloom = rgb(kind === 1 && !this.winter ? "#e8c53a" : (this.place.flowerA ?? "#e8e4d6"));
      const many = 1 + Math.floor(this.random() * 5);
      for (let i = 0; i < many; i++) {
        const h = this.between(dunes ? 0.4 : 0.7, dunes ? 1 : 2.1);
        this.root(
          cx + this.between(-2.4, 2.4),
          z + this.between(-2, 2),
          h,
          1.35,
          CARD.bush,
          0.25,
          leaf,
          kind === 1 || this.random() < 0.15 ? bloom : leaf
        );
      }
    }
    if (dunes || kind === 1) return;
    const crown = blend(rgb(treeB), rgb(this.winter ? "#cfd8e6" : "#d8c24a"), 0.3);
    const groves: [number, number][] = this.homes.map(([x, z, r]) => [
      x + (r + 3) * (this.random() < 0.5 ? -1 : 1),
      z + this.between(2, 9),
    ]);
    for (let k = 0; k < 4; k++) {
      const z = this.between(34, 120);
      groves.push([this.between(0.18, 0.55) * z * (this.random() < 0.5 ? -1 : 1), z]);
    }
    for (const [cx, cz] of groves) {
      const many = 2 + Math.floor(this.random() * 4);
      for (let i = 0; i < many; i++)
        this.root(
          cx + this.between(-3, 3),
          cz + this.between(-3, 3),
          this.between(5, 10),
          0.46,
          CARD.birch,
          0.35,
          crown,
          crown,
          2
        );
    }
  }

  /** Close to the viewer: stands of tall flowers or dry stalks, a fallen trunk, tufts. */
  private foreground(): void {
    const { kind, grassA, grassB, flowerA = "#f3e6d0", flowerB = "#f0b340" } = this.place;
    const dunes = kind === 4;
    const stalk = dunes ? rgb("#a5813f") : blend(rgb(grassA), rgb(grassB), 0.4);
    for (let k = 0; k < (dunes ? 12 : 26); k++) {
      const z = this.between(4.5, 26);
      const cx = this.between(-0.62, 0.62) * z;
      const flower =
        this.winter || dunes ? rgb("#8d6b45") : rgb(this.random() < 0.6 ? flowerA : flowerB);
      const flowering = !this.winter && !dunes && this.random() < 0.7;
      const many = 3 + Math.floor(this.random() * 8);
      for (let i = 0; i < many; i++) {
        const h = this.between(0.45, flowering ? 1.05 : 0.8);
        this.root(
          cx + this.between(-0.8, 0.8),
          z + this.between(-0.8, 0.8),
          h,
          0.55,
          flowering ? CARD.spikes : CARD.reeds,
          1,
          stalk,
          flower,
          1
        );
      }
    }
    // Under snow a fallen trunk reads as anything but wood.
    if (this.winter || (kind !== 0 && kind !== 2)) return;
    for (let k = 0; k < 2; k++) {
      const z = this.between(10, 28);
      const x = this.between(0.2, 0.45) * z * (k ? 1 : -1);
      if (!this.dry(x, z) || !this.free(x, z, 3) || this.ground.rough(x, z, 2) > 0.6) continue;
      // Its own patch of short grass, or it shows as two posts in the meadow.
      this.shadows.push([x + 1.6, z, 1.9, 0.3]);
      this.mesh.at(x, this.ground.height(x, z) - 0.1, z, this.between(-0.5, 0.5));
      log(this.mesh, this.between(2.4, 4), this.random);
    }
  }

  private packShadows(): Float32Array {
    const out = new Float32Array(MAX_SHADOWS * 4);
    // The widest ones show most; the rest do without.
    this.shadows.sort((a, b) => b[2] / b[1] - a[2] / a[1]);
    for (const [i, s] of this.shadows.slice(0, MAX_SHADOWS).entries()) out.set(s, i * 4);
    return out;
  }

  private packChimneys(): Float32Array {
    const out = new Float32Array(MAX_CHIMNEYS * 4);
    for (const [i, p] of this.chimneys.slice(0, MAX_CHIMNEYS).entries()) out.set([...p, 1], i * 4);
    return out;
  }
}
