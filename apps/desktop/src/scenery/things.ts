import { type Colour, type Mesh, Motion, type P, shade } from "./mesh";
import { type Built, PROPS } from "./props";
import type { Hex, ThingName } from "./types";

type Random = () => number;

const BLOOMS = ["#e05a6a", "#f2c14e", "#f4f0e8", "#c86ad0"] as const;

/**
 * Walls, footing, roof, shuttered windows lit from inside and a door with its lamp. Summer
 * fills the boxes under the windows; winter lays snow on the roof and ice along its edge.
 */
function house(
  m: Mesh,
  { w, h, d, wall, top }: { w: number; h: number; d: number; wall: Hex; top: Hex },
  winter: boolean,
  random: Random,
  ox = 0,
  oz = 0
) {
  const x0 = ox - w / 2;
  const z0 = oz - d / 2;
  m.box(x0 - 0.15, -2, z0 - 0.15, x0 + w + 0.15, 0.45, z0 + d + 0.15, "#77716b");
  m.box(x0, 0.45, z0, x0 + w, h, z0 + d, wall);
  m.roof(x0, x0 + w, z0, z0 + d, h, d * 0.42, winter ? "#e6ecf7" : top, wall);
  m.box(x0 - 0.45, h - 0.3, z0 - 0.52, x0 + w + 0.45, h - 0.18, z0 - 0.4, shade(wall, 0.45));
  if (winter)
    for (let x = x0 - 0.35; x < x0 + w + 0.3; x += 0.3 + random() * 0.25)
      m.tri(
        [x, h - 0.28, z0 - 0.48],
        [x + 0.06, h - 0.55 - random() * 0.4, z0 - 0.48],
        [x + 0.12, h - 0.28, z0 - 0.48],
        "#d5e6f8"
      );
  const bays = Math.max(3, Math.round(w / 2.4));
  const floors = h > 4.6 ? [h * 0.2, h * 0.58] : [h * 0.3];
  const door = Math.floor(bays / 2);
  for (let i = 0; i < bays; i++) {
    const c = x0 + ((i + 0.5) * w) / bays;
    for (const [level, y] of floors.entries()) {
      if (i === door && level === 0) continue;
      m.box(c - 0.55, y - 0.08, z0 - 0.07, c + 0.55, y + 1.14, z0, shade(wall, 0.5));
      m.box(
        c - 0.42,
        y + 0.04,
        z0 - 0.1,
        c + 0.42,
        y + 1.02,
        z0 - 0.07,
        "#3b3532",
        (i + level) % 3 ? 1 : 0.2
      );
      m.box(c - 0.03, y + 0.04, z0 - 0.12, c + 0.03, y + 1.02, z0 - 0.1, shade(wall, 0.5));
      m.box(c - 0.62, y - 0.18, z0 - 0.2, c + 0.62, y - 0.08, z0, shade(wall, 0.72));
      for (const s of [-1, 1])
        m.box(
          c + s * 0.57,
          y - 0.02,
          z0 - 0.09,
          c + s * 0.86,
          y + 1.08,
          z0 - 0.05,
          shade(top, 0.9)
        );
      if (level || winter) continue;
      m.box(c - 0.55, y - 0.38, z0 - 0.36, c + 0.55, y - 0.18, z0 - 0.04, "#6b4a33");
      for (let k = 0; k < 9; k++)
        m.gem(
          [c - 0.46 + k * 0.115, y - 0.13 + random() * 0.08, z0 - 0.22 - random() * 0.08],
          0.085,
          k % 2 ? "#4f7a32" : BLOOMS[(i + k) % BLOOMS.length]
        );
    }
  }
  // A lit window high and low in each end wall: seen at dusk from any side.
  for (const [x, out] of [
    [x0, -1],
    [x0 + w, 1],
  ])
    for (const y of floors) {
      const face = x + out * 0.06;
      m.box(
        Math.min(x, face),
        y - 0.04,
        oz - 0.55,
        Math.max(x, face),
        y + 1.1,
        oz + 0.55,
        shade(wall, 0.5)
      );
      m.box(
        Math.min(x, face + out * 0.02),
        y + 0.08,
        oz - 0.42,
        Math.max(x, face + out * 0.02),
        y + 0.98,
        oz + 0.42,
        "#3b3532",
        0.9
      );
      m.box(
        Math.min(x, face + out * 0.04),
        y + 0.08,
        oz - 0.03,
        Math.max(x, face + out * 0.04),
        y + 0.98,
        oz + 0.03,
        shade(wall, 0.5)
      );
    }
  // Beams at the corners, where the walls meet.
  for (const x of [x0, x0 + w])
    for (const z of [z0, z0 + d])
      m.box(x - 0.12, 0.45, z - 0.12, x + 0.12, h, z + 0.12, shade(wall, 0.62));
  const c = x0 + ((door + 0.5) * w) / bays;
  m.box(c - 0.55, 0.45, z0 - 0.08, c + 0.55, 2.4, z0, shade(wall, 0.4));
  m.box(c - 0.42, 0.45, z0 - 0.1, c + 0.42, 2.25, z0 - 0.08, "#4a3226");
  m.box(c - 0.9, 0.1, z0 - 0.9, c + 0.9, 0.42, z0, "#8a837b");
  m.box(c + 0.68, 1.75, z0 - 0.24, c + 0.9, 2.05, z0 - 0.04, "#ffd98a", 1.3);
  for (const [x, z] of [
    [x0 + 0.55, z0 - 0.5],
    [x0 + 1.25, z0 - 0.42],
  ]) {
    m.round(0.26, 0, 0.32, 0.45, "#7a5434", { sides: 10, cx: x, cz: z });
    m.round(0.32, 0.45, 0.26, 0.9, "#8d6a48", { sides: 10, cx: x, cz: z });
    m.round(0.26, 0.9, 0, 0.92, "#5a4030", { sides: 10, cx: x, cz: z });
  }
}

function chimney(m: Mesh, x: number, z: number, from: number, to: number): P {
  m.box(x - 0.4, from, z - 0.4, x + 0.4, to, z + 0.4, "#8a7a70");
  m.box(x - 0.52, to, z - 0.52, x + 0.52, to + 0.22, z + 0.52, "#5c514b");
  return [x, to + 0.5, z];
}

function boat(m: Mesh): void {
  const hull = "#7c3f2a";
  const rim = "#c9a273";
  for (const s of [-1, 1]) {
    m.quad(
      [-2.1, 0.5, s * 0.5],
      [-1.5, -0.2, s * 0.35],
      [1.4, -0.2, s * 0.35],
      [1.7, 0.5, s * 0.62],
      hull
    );
    m.quad([1.7, 0.5, s * 0.62], [1.4, -0.2, s * 0.35], [1.4, -0.2, 0], [2.7, 0.75, 0], hull);
    m.quad(
      [-2.1, 0.5, s * 0.5],
      [1.7, 0.5, s * 0.62],
      [1.7, 0.62, s * 0.66],
      [-2.1, 0.62, s * 0.54],
      rim
    );
  }
  m.quad([-2.1, 0.5, -0.5], [-2.1, -0.2, -0.35], [-2.1, -0.2, 0.35], [-2.1, 0.5, 0.5], hull);
  m.quad([-2.1, 0.36, -0.5], [-2.1, 0.36, 0.5], [1.9, 0.36, 0.55], [1.9, 0.36, -0.55], "#3e2a20");
  for (const x of [-1.1, 0.5]) m.box(x, 0.42, -0.5, x + 0.3, 0.5, 0.5, rim);
}

type Build = (m: Mesh, random: Random, winter: boolean) => Built;

const BUILD: Record<ThingName, Build> = {
  ...PROPS,
  cabin(m, random, winter) {
    house(m, { w: 8, h: 3, d: 6, wall: "#a87248", top: "#96503a" }, winter, random);
    for (let y = 0.7; y < 3; y += 0.42) m.box(-4.05, y, -3.05, 4.05, y + 0.07, -3.0, "#7a5034");
    const top = chimney(m, 2.4, 0.9, 3.4, 6.4);
    // A woodpile by the wall, for the winter.
    for (let i = 0; i < 22; i++) {
      const row = i % 4;
      const x = 4.5 + Math.floor(i / 4) * 0.34;
      m.lump(
        [x, 0.18 + row * 0.3, -1.6 + random() * 0.1],
        [0.17, 0.15, 0.7],
        random,
        (up) => (up > 0.6 ? "#b98f63" : "#6b4a33"),
        0.1
      );
    }
    return { radius: 6, chimney: top };
  },
  farm(m, random, winter) {
    house(m, { w: 12, h: 5.4, d: 8, wall: "#d9b98c", top: "#a5512f" }, winter, random);
    house(m, { w: 7, h: 3.6, d: 6, wall: "#cfa877", top: "#96482b" }, winter, random, 9.4, 1);
    return { radius: 11, chimney: chimney(m, -3, 0.9, 5.5, 9.6) };
  },
  white(m, random, winter) {
    house(m, { w: 9, h: 4.6, d: 7, wall: "#efe9dd", top: "#b55d38" }, winter, random);
    return { radius: 6, chimney: chimney(m, 3, 0.8, 5, 8) };
  },
  chapel(m, random, winter) {
    house(m, { w: 8, h: 5.5, d: 14, wall: "#f2ede2", top: "#a9563a" }, winter, random);
    m.box(-6.4, -2, -7, -2.6, 13, -3.2, "#f2ede2");
    m.box(-6.55, 9.6, -7.15, -2.45, 9.9, -3.05, "#cfc6b6");
    m.box(-5.1, 10.4, -7.1, -3.9, 12.2, -6.9, "#3b3532", 0.6);
    m.roof(-6.4, -2.6, -7, -3.2, 13, 3.4, "#a9563a", "#f2ede2");
    m.box(-4.56, 16.4, -5.16, -4.44, 17.8, -5.04, "#4c372a");
    m.box(-4.9, 17.1, -5.16, -4.1, 17.22, -5.04, "#4c372a");
    return { radius: 9 };
  },
  mill(m) {
    m.round(3.6, -2, 2.7, 9.2, "#f1ece0");
    m.round(3.75, -2, 3.6, 0.7, "#8a837b");
    m.round(3.2, 9, 0, 12.6, "#3a3431");
    m.box(-0.6, 0.2, -3.62, 0.6, 2.4, -3.4, "#4a3527");
    for (const [y, r] of [
      [3.9, 3.19],
      [6.4, 2.95],
    ])
      m.box(-0.35, y, -r - 0.12, 0.35, y + 0.8, -r + 0.3, "#3b3532", 0.5);
    m.moving(Motion.sails, 0, 9.6);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const R = (x: number, y: number): P => [
        Math.cos(a) * x - Math.sin(a) * y,
        Math.sin(a) * x + Math.cos(a) * y,
        -3.7,
      ];
      const bar = (x0: number, y0: number, x1: number, y1: number, c: Colour) =>
        m.quad(R(x0, y0), R(x0, y1), R(x1, y1), R(x1, y0), c);
      bar(-0.14, 0, 0.14, 8.6, "#3f3028");
      bar(0.14, 1.8, 1.7, 8.5, "#e4d6bb");
      for (let j = 0; j < 7; j++) bar(0.1, 1.8 + j * 1.08, 1.8, 1.95 + j * 1.08, "#5a4638");
      bar(1.66, 1.8, 1.82, 8.6, "#5a4638");
    }
    m.moving(Motion.still);
    return { radius: 5 };
  },
  light(m, random, winter) {
    m.round(3.4, -3, 3.1, 0.8, "#8a837b");
    m.round(2.9, 0.8, 2, 7, "#f4f0e8");
    m.round(2.42, 3.6, 2.2, 5.8, "#c4412f");
    m.round(2, 7, 1.6, 13, "#f4f0e8");
    m.round(1.92, 8.4, 1.8, 10.6, "#c4412f");
    m.round(2.3, 13, 2.3, 13.4, "#33312f");
    m.round(1.15, 13.4, 1.15, 15.4, "#fff2c9", { glow: 1.5 });
    m.round(1.5, 15.4, 0, 17, "#33312f");
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * 6.2832;
      m.box(
        Math.cos(a) * 2.2 - 0.05,
        13.4,
        Math.sin(a) * 2.2 - 0.05,
        Math.cos(a) * 2.2 + 0.05,
        14.4,
        Math.sin(a) * 2.2 + 0.05,
        "#33312f"
      );
    }
    m.round(2.25, 14.35, 2.25, 14.45, "#33312f");
    for (const y of [2.2, 6.2, 11.6])
      m.box(-0.3, y, -2.95 + y * 0.1, 0.3, y + 0.8, -2.5 + y * 0.1, "#3b3532", 0.4);
    house(m, { w: 6, h: 2.8, d: 5, wall: "#f4f0e8", top: "#8d4a38" }, winter, random, 7, 1);
    return { radius: 9, chimney: chimney(m, 8.6, 1.6, 3, 5.6) };
  },
  boat(m) {
    m.moving(Motion.afloat);
    boat(m);
    return { radius: 0 };
  },
  sail(m) {
    m.moving(Motion.afloat);
    boat(m);
    m.box(0.1, 0.4, -0.05, 0.2, 6.6, 0.05, "#4c372a");
    m.tri([0.3, 1, 0], [0.3, 6.4, 0], [-2.3, 1.1, 0.2], "#f6efe0");
    m.tri([0.1, 6, 0], [0.1, 1, 0], [2.3, 0.9, 0], "#efe2cc");
    return { radius: 0 };
  },
  bale(m) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832;
      const b = ((i + 1) / n) * 6.2832;
      const p = (t: number, z: number): P => [Math.cos(t) * 0.8, 0.72 + Math.sin(t) * 0.8, z];
      m.quad(p(b, -0.65), p(b, 0.65), p(a, 0.65), p(a, -0.65), i % 3 ? "#d9b45c" : "#cba350");
      m.tri([0, 0.72, -0.65], p(b, -0.65), p(a, -0.65), i % 2 ? "#b98f43" : "#d0a852");
    }
    return { radius: 1.2 };
  },
  tent(m) {
    const n = 5;
    const sag = (i: number) => 2.3 - 0.28 * Math.sin((i / n) * Math.PI);
    for (let i = 0; i < n; i++) {
      const x0 = -3 + i * 1.2;
      const x1 = x0 + 1.2;
      const cloth = i % 2 ? "#efe0c4" : "#b5563a";
      m.quad([x0, 0.2, -2.6], [x0, sag(i), 0], [x1, sag(i + 1), 0], [x1, 0.2, -2.6], cloth);
      m.quad([x1, 0.2, 2.6], [x1, sag(i + 1), 0], [x0, sag(i), 0], [x0, 0.2, 2.6], cloth);
    }
    m.tri([-3, 0.1, 2.4], [-3, 2.2, 0], [-3, 0.1, -2.4], "#5b3d2a", 0.9);
    for (const x of [-3.05, 3.05]) m.box(x - 0.06, 0, -0.06, x + 0.06, 2.75, 0.06, "#6b4a33");
    for (const [x, z] of [
      [-4.6, -2.9],
      [4.6, -2.9],
      [4.6, 2.9],
    ])
      m.box(x - 0.05, -0.2, z - 0.05, x + 0.05, 0.35, z + 0.05, "#6b4a33");
    m.box(-4.4, 0, -4.4, -1.4, 0.07, -3, "#8f3d33");
    return { radius: 5 };
  },
};

export const build = (name: ThingName, m: Mesh, random: Random, winter = false): Built =>
  BUILD[name](m, random, winter);

/** A boulder half sunk in the ground, with moss or snow where rain and snow would lie. */
export function boulder(m: Mesh, r: number, random: Random, rock: Hex, cap: Hex | null): void {
  const grey = 1.05 + random() * 0.45;
  m.lump(
    [0, r * 0.12, 0],
    [r * (0.9 + random() * 0.5), r * (0.55 + random() * 0.45), r * (0.8 + random() * 0.4)],
    random,
    (up) =>
      cap && up + 0.3 * random() > 0.82
        ? cap
        : shade(rock, grey * (0.7 + 0.45 * up + 0.3 * random()))
  );
}

/** A fallen trunk: thinner towards its top, bark in patches of colour, a little moss. */
export function log(m: Mesh, length: number, random: Random): void {
  const sides = 10;
  const parts = 5;
  const thick = 0.3 + random() * 0.1;
  const radius = (x: number) => thick * (1 - (0.35 * x) / length);
  const p = (x: number, t: number): P => [
    x,
    thick * 0.7 + Math.sin(t) * radius(x),
    Math.cos(t) * radius(x),
  ];
  for (let k = 0; k < parts; k++) {
    const x0 = (length * k) / parts;
    const x1 = (length * (k + 1)) / parts;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * 6.2832;
      const b = ((i + 1) / sides) * 6.2832;
      const moss = Math.sin(a) > 0.7 && random() < 0.3;
      const bark = shade(i % 2 ? "#5a4030" : "#76543a", 0.8 + random() * 0.45);
      m.quad(p(x0, a), p(x0, b), p(x1, b), p(x1, a), moss ? "#66752f" : bark);
      if (k === 0) m.tri([0, thick * 0.7, 0], p(0, b), p(0, a), i % 2 ? "#b89064" : "#9c764e");
      if (k === parts - 1)
        m.tri([length, thick * 0.7, 0], p(length, a), p(length, b), i % 2 ? "#b89064" : "#9c764e");
    }
  }
  // What is left of the branches, and what has taken to the bark since.
  for (const [at, out, up] of [
    [0.24, 0.7, 0.8],
    [0.55, -0.55, 0.55],
    [0.8, 0.35, 0.45],
  ]) {
    const foot: P = [length * at, thick, 0];
    const tip: P = [length * at + 0.45, thick + up, out];
    m.beam(foot, tip, 0.1, 0.03, "#8a6646");
    m.beam(tip, [tip[0] + 0.35, tip[1] + 0.12, tip[2] + out * 0.3], 0.03, 0.01, "#8a6646");
  }
  for (let i = 0; i < 3; i++) {
    const x = random() * length;
    m.lump([x, thick * 1.55, 0], [0.22, 0.1, 0.18], random, (lit) =>
      shade("#66752f", 0.7 + 0.6 * lit)
    );
  }
  for (let i = 0; i < 6; i++)
    m.gem(
      [length * (0.1 + random() * 0.3), thick * (0.6 + random()), -radius(0) - 0.03],
      0.09,
      "#d9a066"
    );
}

/** A sheep: a fleece, a dark head that goes down to graze, four legs. */
export function sheep(m: Mesh, random: Random): void {
  m.lump([0, 0.98, 0], [0.74, 0.5, 0.48], random, (up) => shade("#efe8da", 0.85 + 0.2 * up), 0.16);
  for (const [x, z] of [
    [-0.35, -0.2],
    [0.35, -0.2],
    [-0.35, 0.2],
    [0.35, 0.2],
  ])
    m.box(x - 0.06, 0, z - 0.06, x + 0.06, 0.66, z + 0.06, "#2e2723");
  m.moving(Motion.graze, random() * 6.28);
  m.lump([0.88, 1.16, 0], [0.28, 0.25, 0.21], random, () => "#3a312c", 0.08);
  for (const z of [-0.14, 0.14])
    m.box(0.74, 1.34, z * 1.3 - 0.04, 0.86, 1.46, z * 1.3 + 0.04, "#3a312c");
  m.moving(Motion.still);
}

/** A jetty of planks on posts, running `length` metres along +x from the shore. */
export function jetty(m: Mesh, length: number, random: Random): void {
  for (let x = 0; x < length; x += 0.46)
    m.box(
      x,
      0.36 + random() * 0.03,
      -1.15 - random() * 0.12,
      x + 0.38,
      0.54,
      1.15 + random() * 0.12,
      shade("#a8825c", 0.8 + random() * 0.45)
    );
  for (let x = 0.3; x <= length; x += 1.9)
    for (const z of [-1.05, 1.05])
      m.box(x - 0.13, -3, z - 0.13, x + 0.13, 1.05, z + 0.13, "#4a3527");
}

/** One length of a dry stone wall or of a wooden fence, from the origin along +x. */
export function wall(m: Mesh, length: number, rise: number, random: Random, stone: Hex): void {
  for (let course = 0; course < 3; course++)
    for (let x = (course % 2) * 0.3; x < length; x += 0.55 + random() * 0.2)
      m.lump(
        [x, 0.14 + course * 0.27 + (rise * x) / length, (random() - 0.5) * 0.08],
        [0.36, 0.17, 0.27 - course * 0.04],
        random,
        (up) => shade(stone, 0.75 + up * 0.35 + random() * 0.2),
        0.2
      );
}

export function fence(m: Mesh, length: number, rise: number, random: Random): void {
  const tall = 1.05 + random() * 0.12;
  m.box(-0.07, -0.5, -0.07, 0.07, tall, 0.07, "#7c6a57");
  for (const y of [0.45, 0.86]) {
    const sag = 0.05 * random();
    m.quad(
      [0, y, 0.02],
      [length, y + rise - sag, 0.02],
      [length, y + rise + 0.1 - sag, 0.02],
      [0, y + 0.1, 0.02],
      "#8d7a65"
    );
    m.quad(
      [0, y + 0.1, -0.02],
      [length, y + rise + 0.1 - sag, -0.02],
      [length, y + rise - sag, -0.02],
      [0, y, -0.02],
      "#8d7a65"
    );
  }
}
