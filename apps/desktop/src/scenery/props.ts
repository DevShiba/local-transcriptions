/* The smaller things of a landscape: animals, camps, boats, ruins and what people left about. */
import { type Colour, type Mesh, Motion, type P, shade } from "./mesh";

type Random = () => number;

export interface Built {
  /** Half the ground it covers, for its shadow. */
  radius: number;
  /** Where smoke leaves it, seen from its own anchor. */
  chimney?: P;
}

const TAU = 6.2832;
const TIMBER = "#6b4a33";
const DARK = "#3a2b22";

/** A flat many-sided disc: water, a lily pad, foam. */
function disc(m: Mesh, [x, y, z]: P, rx: number, rz: number, colour: Colour, sides = 12): void {
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    const b = ((i + 1) / sides) * TAU;
    m.tri(
      [x, y, z],
      [x + Math.cos(b) * rx, y, z + Math.sin(b) * rz],
      [x + Math.cos(a) * rx, y, z + Math.sin(a) * rz],
      colour
    );
  }
}

/** A wheel standing in the x-y plane. */
function wheel(m: Mesh, [x, y, z]: P, r: number): void {
  const at = (i: number): P => [
    x + Math.cos((i / 10) * TAU) * r,
    y + Math.sin((i / 10) * TAU) * r,
    z,
  ];
  for (let i = 0; i < 10; i++) {
    m.beam(at(i), at(i + 1), 0.07, 0.07, DARK);
    if (i % 2) m.beam([x, y, z], at(i), 0.035, 0.035, TIMBER);
  }
}

function lamp(m: Mesh): Built {
  m.beam([0, -0.4, 0], [0, 2.5, 0], 0.09, 0.07, DARK);
  m.beam([0, 2.4, 0], [0.55, 2.55, 0], 0.045, 0.045, DARK);
  m.box(0.4, 2.02, -0.15, 0.7, 2.42, 0.15, "#ffd98a", 1.5);
  m.round(0.27, 2.42, 0, 2.64, "#2e2a28", { sides: 6, cx: 0.55 });
  return { radius: 0.5 };
}

function campfire(m: Mesh, random: Random): Built {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    m.lump(
      [Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75],
      [0.22, 0.17, 0.22],
      random,
      (up) => shade("#8a8580", 0.6 + 0.5 * up),
      0.2
    );
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    m.beam([Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55], [0, 0.42, 0], 0.09, 0.07, DARK);
  }
  m.moving(Motion.flame, random() * TAU);
  for (const [x, z, h, colour] of [
    [0, 0, 1.25, "#ff9a2e"],
    [0.22, 0.12, 0.8, "#ff6a1f"],
    [-0.2, -0.08, 0.95, "#ffc04a"],
  ] as const) {
    m.tri([x - 0.24, 0.14, z], [x, h, z], [x + 0.24, 0.14, z], colour, 1.6);
    m.tri([x, 0.14, z + 0.24], [x, h, z], [x, 0.14, z - 0.24], colour, 1.6);
  }
  m.moving(Motion.still);
  // Two logs to sit on.
  for (const [x0, z0, x1, z1] of [
    [-1.9, -0.7, -1.3, 1.1],
    [1.2, 1.2, 2.1, -0.4],
  ])
    m.beam([x0, 0.22, z0], [x1, 0.22, z1], 0.24, 0.22, TIMBER);
  return { radius: 2.2, chimney: [0, 1.3, 0] };
}

/** An A-frame of canvas with its flap open and a light inside. */
function bivouac(m: Mesh): Built {
  const canvas = "#8c9a5e";
  m.quad([-1.6, 0, -1.5], [-1.6, 1.7, 0], [1.6, 1.7, 0], [1.6, 0, -1.5], canvas);
  m.quad([1.6, 0, 1.5], [1.6, 1.7, 0], [-1.6, 1.7, 0], [-1.6, 0, 1.5], shade(canvas, 0.8));
  m.tri([1.6, 0, 1.5], [1.6, 1.7, 0], [1.6, 0, -1.5], "#4a4a32");
  m.tri([-1.62, 0.05, 0.55], [-1.62, 1.25, 0], [-1.62, 0.05, -0.55], "#ffc56a", 0.8);
  m.tri([-1.6, 0, -1.5], [-1.6, 1.7, 0], [-1.6, 0, -0.55], shade(canvas, 1.15));
  m.tri([-1.6, 0, 0.55], [-1.6, 1.7, 0], [-1.6, 0, 1.5], shade(canvas, 1.15));
  for (const x of [-1.65, 1.65]) m.beam([x, -0.3, 0], [x, 1.95, 0], 0.05, 0.04, TIMBER);
  return { radius: 2.2 };
}

function duck(m: Mesh, x: number, z: number, k: number, head: Colour, random: Random): void {
  const down = (up: number) => shade(k < 0.6 ? "#c9b06a" : "#8a6f52", 0.8 + 0.3 * up);
  m.lump([x, 0.16 * k, z], [0.42 * k, 0.2 * k, 0.24 * k], random, down, 0.06);
  m.lump([x + 0.34 * k, 0.45 * k, z], [0.16 * k, 0.16 * k, 0.14 * k], random, () => head, 0.04);
  m.gem([x + 0.54 * k, 0.42 * k, z], 0.09 * k, "#e8902c");
  m.tri(
    [x - 0.35 * k, 0.2 * k, z - 0.1 * k],
    [x - 0.62 * k, 0.42 * k, z],
    [x - 0.35 * k, 0.2 * k, z + 0.1 * k],
    "#6b5643"
  );
}

/** A mother duck and the young that follow. */
function ducks(m: Mesh, random: Random): Built {
  m.moving(Motion.afloat);
  duck(m, 0, 0, 1.2, "#2f6b4a", random);
  for (let i = 1; i <= 4; i++)
    duck(m, -0.9 * i - 0.2, 0.35 * Math.sin(i * 1.9), 0.55, "#b99a58", random);
  m.moving(Motion.still);
  return { radius: 0 };
}

function heron(m: Mesh, random: Random): Built {
  const slate = (up: number) => shade("#93a3b3", 0.75 + 0.35 * up);
  for (const z of [-0.12, 0.12]) m.beam([0, -0.6, z], [0.05, 0.85, z], 0.03, 0.035, "#8a7650");
  m.lump([0, 1.05, 0], [0.45, 0.24, 0.2], random, slate, 0.05);
  m.tri([-0.35, 1.1, -0.1], [-0.85, 0.82, 0], [-0.35, 1.1, 0.1], "#5d6a7c");
  m.beam([0.3, 1.12, 0], [0.55, 1.45, 0], 0.09, 0.06, "#c4cdd6");
  m.beam([0.55, 1.45, 0], [0.45, 1.75, 0], 0.06, 0.055, "#c4cdd6");
  m.lump([0.53, 1.8, 0], [0.13, 0.09, 0.08], random, () => "#e8ecef", 0.02);
  m.beam([0.62, 1.79, 0], [1.02, 1.72, 0], 0.035, 0.005, "#d9a53a");
  return { radius: 0.4 };
}

/** Pads on still water, a few of them in flower. */
function lilies(m: Mesh, random: Random): Built {
  for (let i = 0; i < 26; i++) {
    const x = (random() - 0.5) * 9;
    const z = (random() - 0.5) * 5;
    const r = 0.22 + random() * 0.24;
    disc(m, [x, 0.04, z], r, r, shade("#3f6b33", 0.8 + random() * 0.5), 7);
    if (i % 5 === 0) {
      m.gem([x, 0.14, z], 0.13, "#f6d7e4");
      m.gem([x, 0.22, z], 0.07, "#ffd34a");
    }
  }
  return { radius: 0 };
}

/** A deer whose head goes down to graze. */
function deer(m: Mesh, random: Random): Built {
  const coat = "#a4703f";
  m.lump([0, 0.95, 0], [0.62, 0.32, 0.26], random, (up) => shade(coat, 0.75 + 0.35 * up), 0.07);
  m.lump([-0.56, 1.02, 0], [0.13, 0.17, 0.17], random, () => "#efe5d2", 0.05);
  for (const [x, z] of [
    [-0.38, -0.16],
    [0.38, -0.16],
    [-0.38, 0.16],
    [0.38, 0.16],
  ])
    m.beam([x, 0, z], [x * 0.9, 0.85, z * 0.8], 0.035, 0.07, "#6f4a2c");
  const stag = random() < 0.5;
  m.moving(Motion.graze, random() * TAU);
  m.beam([0.45, 1.05, 0], [0.8, 1.5, 0], 0.14, 0.08, coat);
  m.lump([0.92, 1.55, 0], [0.22, 0.12, 0.11], random, () => coat, 0.04);
  m.gem([1.13, 1.52, 0], 0.05, DARK);
  for (const z of [-0.1, 0.1]) m.tri([0.8, 1.63, z], [0.72, 1.85, z * 2], [0.9, 1.65, z], coat);
  if (stag)
    for (const z of [-1, 1]) {
      m.beam([0.86, 1.64, z * 0.06], [0.74, 2.02, z * 0.24], 0.025, 0.02, "#d8c29a");
      m.beam([0.79, 1.86, z * 0.17], [1.02, 2.05, z * 0.26], 0.018, 0.012, "#d8c29a");
      m.beam([0.74, 2.02, z * 0.24], [0.58, 2.2, z * 0.2], 0.018, 0.01, "#d8c29a");
    }
  m.moving(Motion.still);
  return { radius: 0.8 };
}

/** A camel under its packs. */
function camel(m: Mesh, random: Random): Built {
  const hide = "#b9824a";
  const skin = (up: number) => shade(hide, 0.72 + 0.4 * up);
  m.lump([0, 1.85, 0], [1.1, 0.55, 0.45], random, skin, 0.06);
  m.lump([-0.1, 2.35, 0], [0.55, 0.5, 0.35], random, skin, 0.08);
  for (const [x, z, step] of [
    [-0.75, -0.25, -0.3],
    [0.7, -0.25, 0.25],
    [-0.75, 0.25, 0.2],
    [0.7, 0.25, -0.2],
  ]) {
    m.beam([x, 1.65, z], [x + step * 0.3, 0.9, z], 0.15, 0.08, hide);
    m.beam([x + step * 0.3, 0.9, z], [x + step, 0, z], 0.08, 0.07, shade(hide, 0.8));
  }
  m.beam([0.9, 1.9, 0], [1.55, 2.35, 0], 0.24, 0.13, hide);
  m.beam([1.55, 2.35, 0], [1.72, 2.95, 0], 0.13, 0.11, hide);
  m.lump([1.92, 3.02, 0], [0.32, 0.16, 0.14], random, skin, 0.04);
  m.beam([-1.05, 2, 0], [-1.25, 1.2, 0], 0.06, 0.02, DARK);
  m.box(-0.62, 1.9, -0.53, 0.42, 2.45, 0.53, "#a83f35");
  m.box(-0.62, 2.0, -0.55, 0.42, 2.1, 0.55, "#e2b04a");
  for (const z of [-0.62, 0.62])
    m.lump([-0.15, 1.9, z], [0.34, 0.3, 0.2], random, () => "#8a6a44", 0.1);
  return { radius: 1.6 };
}

/** A date palm leaning a little, its crown of drooping fronds. */
function palm(m: Mesh, random: Random): Built {
  const tall = 5.2 + random() * 2.6;
  const lean = (random() - 0.5) * 1.8;
  const trunk = (t: number): P => [lean * t * t, -0.4 + (tall + 0.4) * t, 0];
  for (let i = 0; i < 7; i++)
    m.beam(
      trunk(i / 7),
      trunk((i + 1) / 7),
      0.24 - i * 0.012,
      0.2 - i * 0.012,
      shade("#8a6440", i % 2 ? 0.85 : 1.1)
    );
  const top = trunk(1);
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * TAU + random() * 0.5;
    const out = 2.4 + random() * 1.1;
    const along = (t: number): P => [
      top[0] + Math.cos(a) * out * t,
      top[1] + 1.1 * t - 2.1 * t * t,
      top[2] + Math.sin(a) * out * t,
    ];
    const green = shade(f % 2 ? "#679a34" : "#94bb48", 0.9 + random() * 0.25);
    for (let i = 0; i < 5; i++) {
      const p = along(i / 5);
      const q = along((i + 1) / 5);
      const w = 0.5 * Math.sin(((i + 0.6) / 5.4) * Math.PI);
      const side: P = [-Math.sin(a) * w, -0.18, Math.cos(a) * w];
      m.tri(p, q, [p[0] + side[0], p[1] + side[1], p[2] + side[2]], green);
      m.tri(q, p, [p[0] - side[0], p[1] + side[1], p[2] - side[2]], green);
    }
  }
  for (const [x, z] of [
    [-0.18, 0],
    [0.14, 0.12],
    [0.05, -0.18],
  ])
    m.gem([top[0] + x, top[1] - 0.22, top[2] + z], 0.19, "#8a4a26");
  return { radius: 1.4 };
}

/** Water standing in the sand, with a damp rim. */
function pool(m: Mesh, random: Random): Built {
  disc(m, [0, 0.16, 0], 8.6, 5.6, "#8a6a3a", 22);
  disc(m, [0.2, 0.2, 0], 7.4, 4.6, "#2f7f86", 22);
  disc(m, [-1, 0.22, 0.6], 4, 2.2, "#5cb0a8", 16);
  for (let i = 0; i < 14; i++) {
    const a = random() * TAU;
    m.lump(
      [Math.cos(a) * 8, 0.15, Math.sin(a) * 5.1],
      [0.35 + random() * 0.4, 0.22, 0.35],
      random,
      (up) => shade("#9c7b56", 0.6 + 0.5 * up)
    );
  }
  return { radius: 0 };
}

/** Columns still standing in the sand, two of them under one stone. */
function columns(m: Mesh, random: Random): Built {
  const stone = "#d9bd8c";
  for (const [x, z, h] of [
    [-3, 0, 4.6],
    [-0.6, 0.3, 4.6],
    [2.2, -0.2, 2.9],
    [4.2, 1, 1.6],
  ]) {
    m.round(0.62, -1, 0.56, 0.35, shade(stone, 0.8), { sides: 10, cx: x, cz: z });
    for (let y = 0.35; y < h; y += 0.72)
      m.round(0.42, y, 0.4, Math.min(h, y + 0.68), shade(stone, 0.85 + random() * 0.3), {
        sides: 10,
        cx: x,
        cz: z,
      });
  }
  m.box(-3.7, 4.6, -0.45, 0.2, 5.2, 0.85, shade(stone, 1.05));
  m.beam([1.2, 0.25, 2.2], [3.6, 0.2, 2.9], 0.42, 0.42, shade(stone, 0.9));
  return { radius: 4 };
}

/** What is left of a watchtower: a broken drum of coursed stone, ivy and fallen blocks. */
function ruin(m: Mesh, random: Random): Built {
  const sides = 24;
  const r = 2.7;
  const p = (t: number, y: number, out = r): P => [Math.cos(t) * out, y, Math.sin(t) * out];
  for (let i = 0; i < sides; i++) {
    const whole = Math.max(0, Math.sin((i / sides) * TAU * 0.5 + 0.6));
    const high = 1.4 + 6.2 * whole ** 2.4 + random() * 1.1;
    // Alternate courses start half a stone round, as a mason lays them.
    for (let course = 0; course * 0.55 - 1 < high; course++) {
      const y = course * 0.55 - 1;
      const a = ((i + (course % 2) * 0.5) / sides) * TAU;
      const b = a + TAU / sides;
      const stone = shade("#99938a", 0.82 + random() * 0.34);
      // The wall is battered: thicker at the foot than where it broke off.
      const out = r * (1 - 0.02 * y) + random() * 0.09;
      m.quad(p(a, y, out), p(a, y + 0.5, out), p(b, y + 0.5, out), p(b, y, out), stone);
      m.quad(
        p(a, y + 0.5, out),
        p(a, y + 0.55, out - 0.35),
        p(b, y + 0.55, out - 0.35),
        p(b, y + 0.5, out),
        shade(stone, 1.2)
      );
    }
  }
  m.box(-0.7, 0, -r - 0.16, 0.7, 2, -r + 0.3, "#23201e");
  m.box(-0.9, 2, -r - 0.22, 0.9, 2.35, -r + 0.3, "#b3ada2");
  for (const [x, y] of [
    [-1.4, 4.2],
    [0.6, 3.1],
  ]) {
    m.box(x, y, -r - 0.1, x + 0.45, y + 0.95, -r + 0.6, "#23201e");
    m.box(x - 0.12, y - 0.14, -r - 0.18, x + 0.57, y, -r + 0.4, "#b3ada2");
  }
  for (let i = 0; i < 46; i++) {
    const a = 0.9 + random() * 2.2 + (i % 3 ? 0 : 2.6);
    const y = random() ** 1.6 * 5;
    m.lump(p(a, y, r + 0.06), [0.34, 0.27, 0.34], random, (up) => shade("#3f5a34", 0.7 + 0.6 * up));
  }
  for (let i = 0; i < 14; i++) {
    const a = random() * TAU;
    const out = r + 0.7 + random() * 2.8;
    m.lump(
      p(a, 0.15, out),
      [0.3 + random() * 0.4, 0.26, 0.3 + random() * 0.3],
      random,
      (up) => shade("#99938a", 0.6 + random() * 0.2 + 0.4 * up),
      0.4
    );
  }
  return { radius: 5 };
}

function well(m: Mesh, random: Random): Built {
  for (let course = 0; course < 3; course++)
    for (let i = 0; i < 11; i++) {
      const a = ((i + course * 0.5) / 11) * TAU;
      m.lump(
        [Math.cos(a) * 0.9, 0.16 + course * 0.3, Math.sin(a) * 0.9],
        [0.28, 0.18, 0.28],
        random,
        (up) => shade("#9a938a", 0.65 + 0.45 * up),
        0.15
      );
    }
  disc(m, [0, 0.7, 0], 0.75, 0.75, "#16262c");
  for (const x of [-0.95, 0.95]) m.beam([x, 0, 0], [x, 2.3, 0], 0.09, 0.08, TIMBER);
  m.beam([-0.95, 1.75, 0], [0.95, 1.75, 0], 0.05, 0.05, DARK);
  m.beam([0, 1.75, 0], [0, 1.2, 0], 0.015, 0.015, DARK);
  m.box(-0.2, 0.88, -0.2, 0.2, 1.2, 0.2, "#8d6a48");
  m.roof(-1.15, 1.15, -0.6, 0.6, 2.25, 0.62, "#96482b", "#7c5b40");
  return { radius: 1.6 };
}

/** A two-wheeled cart with its shafts down, carrying whatever was last loaded. */
function cart(m: Mesh, random: Random): Built {
  const load = (["#d9b45c", "#c9b28a", "#c25b4a"] as const)[Math.floor(random() * 3)];
  m.box(-1.3, 0.78, -0.72, 1.3, 0.92, 0.72, "#c39562");
  for (const z of [-0.72, 0.66]) m.box(-1.3, 0.92, z, 1.3, 1.36, z + 0.06, "#a3754c");
  m.box(-1.36, 0.92, -0.72, -1.3, 1.36, 0.72, "#a3754c");
  for (const z of [-0.86, 0.86]) wheel(m, [-0.15, 0.72, z], 0.72);
  for (const z of [-0.5, 0.5]) m.beam([1.3, 0.85, z], [2.9, 0.1, z * 0.8], 0.06, 0.05, "#a3754c");
  for (const [x, z] of [
    [-0.75, -0.2],
    [0, 0.2],
    [0.7, -0.15],
    [-0.1, -0.1],
  ])
    m.lump([x, 1.35, z], [0.5, 0.36, 0.46], random, (up) => shade(load, 0.75 + 0.35 * up), 0.3);
  return { radius: 1.9 };
}

/** A row of hives, each a different paint. */
function hives(m: Mesh): Built {
  for (const [i, paint] of (
    ["#efe7d4", "#e3b23c", "#7fa6c9", "#c9674a", "#efe7d4"] as const
  ).entries()) {
    const x = i * 1.25 - 2.5;
    for (const dx of [-0.3, 0.24]) m.box(x + dx, -0.2, -0.3, x + dx + 0.06, 0.35, -0.24, TIMBER);
    m.box(x - 0.36, 0.35, -0.34, x + 0.36, 0.72, 0.34, paint);
    m.box(x - 0.36, 0.75, -0.34, x + 0.36, 1.1, 0.34, shade(paint, 0.86));
    m.box(x - 0.16, 0.42, -0.37, x + 0.16, 0.48, -0.34, "#1f1a17");
    m.roof(x - 0.36, x + 0.36, -0.36, 0.36, 1.12, 0.34, "#b4583a", "#8d6a48", 0.08);
  }
  return { radius: 3.2 };
}

function scarecrow(m: Mesh, random: Random): Built {
  m.beam([0, -0.3, 0], [0, 1.9, 0], 0.07, 0.06, TIMBER);
  m.beam([-1.05, 1.55, 0], [1.05, 1.55, 0], 0.05, 0.05, TIMBER);
  m.moving(Motion.cloth, random() * TAU, 1.65);
  m.quad(
    [-0.45, 0.75, -0.1],
    [-0.28, 1.68, -0.1],
    [0.28, 1.68, -0.1],
    [0.45, 0.75, -0.1],
    "#b5432f"
  );
  m.quad([-0.3, 1.2, -0.12], [-0.3, 1.34, -0.12], [0.3, 1.34, -0.12], [0.3, 1.2, -0.12], "#e8c25a");
  for (const s of [-1, 1])
    m.quad(
      [s * 0.25, 1.4, -0.09],
      [s * 0.25, 1.68, -0.09],
      [s * 0.88, 1.64, -0.09],
      [s * 0.82, 1.3, -0.09],
      "#b5432f"
    );
  m.moving(Motion.still);
  // Straw where the hands and feet would be.
  for (const [x, y, dx, dy] of [
    [-1.02, 1.55, -0.3, -0.12],
    [1.02, 1.55, 0.3, -0.12],
    [-0.2, 0.8, -0.14, -0.35],
    [0.2, 0.8, 0.14, -0.35],
  ])
    for (let k = -1; k <= 1; k++)
      m.beam([x, y, 0], [x + dx + k * 0.06, y + dy + k * 0.08, 0], 0.035, 0.008, "#e3bd5a");
  m.lump([0, 1.98, 0], [0.26, 0.28, 0.24], random, () => "#e6d2a2", 0.08);
  for (const x of [-0.09, 0.09]) m.gem([x, 2.02, -0.25], 0.045, DARK);
  m.round(0.62, 2.16, 0.52, 2.22, "#8d5a2a", { sides: 10 });
  m.round(0.32, 2.2, 0.06, 2.72, "#8d5a2a", { sides: 10 });
  return { radius: 0.9 };
}

function haystack(m: Mesh, random: Random): Built {
  const straw = () => shade("#d6ac4e", 0.82 + random() * 0.3);
  const tiers = [
    [1.6, -0.3, 1.75, 0.8],
    [1.75, 0.8, 1.35, 1.8],
    [1.35, 1.8, 0.7, 2.6],
    [0.7, 2.6, 0, 3.05],
  ];
  for (const [r0, y0, r1, y1] of tiers) m.round(r0, y0, r1, y1, straw(), { sides: 12 });
  m.beam([0, 2.9, 0], [0, 3.55, 0], 0.05, 0.04, TIMBER);
  return { radius: 2 };
}

function bench(m: Mesh): Built {
  for (const x of [-0.85, 0.75]) {
    m.box(x, -0.2, -0.28, x + 0.1, 0.48, -0.18, DARK);
    m.box(x, -0.2, 0.18, x + 0.1, 1.1, 0.28, DARK);
  }
  m.box(-1, 0.46, -0.32, 1, 0.56, 0.3, "#9a7450");
  for (const y of [0.72, 0.96]) m.box(-1, y, 0.16, 1, y + 0.14, 0.24, "#8d6a48");
  return { radius: 1.2 };
}

function signpost(m: Mesh): Built {
  m.beam([0, -0.3, 0], [0, 2.1, 0], 0.09, 0.07, TIMBER);
  for (const [y, s, tone] of [
    [1.78, 1, "#d9c29a"],
    [1.36, -1, "#c9ad80"],
  ] as const) {
    m.box(Math.min(0, s * 0.9), y, -0.1, Math.max(0, s * 0.9), y + 0.3, -0.04, tone);
    m.tri([s * 0.9, y, -0.1], [s * 0.9, y + 0.3, -0.1], [s * 1.15, y + 0.15, -0.1], tone);
  }
  return { radius: 0.4 };
}

function mushrooms(m: Mesh, random: Random): Built {
  for (let i = 0; i < 9; i++) {
    const x = (random() - 0.5) * 2.2;
    const z = (random() - 0.5) * 1.6;
    const s = 0.3 + random() * 0.35;
    m.beam([x, -0.1, z], [x, 0.34 * s, z], 0.07 * s, 0.06 * s, "#efe6d3");
    m.round(0.27 * s, 0.3 * s, 0.19 * s, 0.44 * s, "#b8321f", { sides: 8, cx: x, cz: z });
    m.round(0.19 * s, 0.44 * s, 0, 0.53 * s, "#cf3f26", { sides: 8, cx: x, cz: z });
    for (let k = 0; k < 3; k++)
      m.gem(
        [x + Math.cos(k * 2.2) * 0.14 * s, 0.47 * s, z + Math.sin(k * 2.2) * 0.14 * s],
        0.035 * s,
        "#f6efe0"
      );
  }
  return { radius: 0 };
}

function pumpkins(m: Mesh, random: Random): Built {
  for (let i = 0; i < 9; i++) {
    const x = (random() - 0.5) * 4;
    const z = (random() - 0.5) * 2.4;
    const r = 0.22 + random() * 0.24;
    const skin = shade("#e0761f", 0.8 + random() * 0.4);
    m.lump(
      [x, r * 0.6, z],
      [r * 1.15, r * 0.78, r * 1.15],
      random,
      (up) => shade(skin, 0.75 + 0.35 * up),
      0.1
    );
    m.beam([x, r * 1.3, z], [x + 0.06, r * 1.3 + 0.18, z], 0.04, 0.03, "#5d6b2a");
  }
  return { radius: 2 };
}

/** Sawn trunks stacked, their pale ends to the viewer. */
function logpile(m: Mesh, random: Random): Built {
  const r = 0.26;
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5 - row; i++) {
      const x = (i - (4 - row) / 2) * r * 2.05;
      const y = r + row * r * 1.75;
      m.beam(
        [x, y, -1.2 - random() * 0.2],
        [x, y, 1.2],
        r,
        r,
        shade("#6e4c33", 0.8 + random() * 0.4)
      );
      m.gem([x, y, -1.45], r * 0.7, "#c79a66");
    }
  for (const x of [-1.45, 1.45]) m.beam([x, -0.3, 0], [x, 1.05, 0], 0.08, 0.07, DARK);
  return { radius: 1.8 };
}

/** A snow-laden or summer conifer, shoulder high to house high. */
function conifer(
  m: Mesh,
  x: number,
  z: number,
  tall: number,
  snowy: boolean,
  random: Random
): void {
  m.beam([x, -0.4, z], [x, tall * 0.3, z], tall * 0.035, tall * 0.03, DARK);
  const green = shade(snowy ? "#27443c" : "#1f3d27", 0.85 + random() * 0.35);
  const sides = 11;
  for (let i = 0; i < 5; i++) {
    const y = tall * (0.16 + i * 0.155);
    const r = tall * (0.27 - i * 0.042);
    const tip: P = [x, y + tall * 0.3 - i * tall * 0.014, z];
    // A ragged skirt: boughs of different lengths, their ends hanging at different heights.
    const turn = random() * TAU;
    const rim = Array.from({ length: sides }, (_, k): P => {
      const a = turn + (k / sides) * TAU;
      const out = r * (k % 2 ? 0.7 + random() * 0.2 : 0.95 + random() * 0.3);
      return [x + Math.cos(a) * out, y - random() * tall * 0.035, z + Math.sin(a) * out];
    });
    // Snow lies on the upper side of each bough and reaches down it unevenly.
    const lie = rim.map((end) => {
      const down = 0.3 + random() * 0.55;
      return [0, 1, 2].map((c) => tip[c] + (end[c] - tip[c]) * down * (c === 1 ? 0.93 : 1.05)) as P;
    });
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      m.tri(rim[k], tip, rim[next], shade(green, k % 2 ? 0.86 : 1.08));
      if (snowy) m.tri(lie[k], tip, lie[next], k % 2 ? "#dfe7f4" : "#f4f7fd");
    }
  }
}

function pines(m: Mesh, random: Random, snowy: boolean): Built {
  for (const [x, z, k] of [
    [0, 0, 1],
    [-1.9, 0.8, 0.68],
    [1.7, 1.3, 0.8],
    [2.9, -0.6, 0.48],
  ])
    conifer(m, x, z, (4.6 + random()) * k, snowy, random);
  return { radius: 3 };
}

/** Tall dark cypresses standing together. */
function cypresses(m: Mesh, random: Random): Built {
  for (const [x, z, k] of [
    [0, 0, 1],
    [1.8, 0.7, 0.78],
    [-1.6, 1.1, 0.62],
  ]) {
    const tall = (7 + random() * 2) * k;
    const green = shade("#2f4a2c", 0.85 + random() * 0.3);
    m.round(0.35, -0.3, 0.95 * k, tall * 0.28, green, { sides: 9, cx: x, cz: z });
    m.round(0.95 * k, tall * 0.28, 0.6 * k, tall * 0.7, shade(green, 1.12), {
      sides: 9,
      cx: x,
      cz: z,
    });
    m.round(0.6 * k, tall * 0.7, 0, tall, green, { sides: 9, cx: x, cz: z });
  }
  return { radius: 2.4 };
}

/** A rock in the lake with its own little wood. */
function islet(m: Mesh, random: Random): Built {
  for (const [x, z, r] of [
    [0, 0, 5.5],
    [-5, 1, 2.8],
    [4.6, -1, 3.2],
    [7.6, 1, 1.4],
  ])
    m.lump([x, 0.1, z], [r, r * 0.3, r * 0.65], random, (up) =>
      up > 0.7 ? "#56682f" : shade("#7d7a80", 0.6 + 0.6 * up)
    );
  for (const [x, z, k] of [
    [-1.4, 0, 1],
    [1, 0.8, 0.8],
    [2.6, -0.3, 0.62],
    [-4.6, 0.8, 0.5],
  ])
    conifer(m, x, z, 7 * k + random(), false, random);
  return { radius: 0 };
}

const STACK = 2.6;

/** Rocks standing out of the sea, broken water round their feet. */
function stack(m: Mesh, random: Random): Built {
  for (const [x, z, r, h] of [
    [0, 0, 3, 6.5],
    [4.8, 1.5, 1.8, 3],
    [-4.2, -0.6, 1.4, 1.8],
    [7.4, -1, 0.9, 0.9],
  ]) {
    m.lump(
      [x * STACK, h * STACK * 0.3, z * STACK],
      [r * STACK, h * STACK * 0.7, r * STACK * 0.85],
      random,
      (up) => shade("#8b7a69", 0.55 + 0.65 * up),
      0.36
    );
    for (let i = 0; i < 16; i++) {
      const a = random() * TAU;
      disc(
        m,
        [(x + Math.cos(a) * r * 1.05) * STACK, 0.1, (z + Math.sin(a) * r * 0.95) * STACK],
        (0.35 + random() * 0.8) * STACK,
        (0.25 + random() * 0.4) * STACK,
        "#dfeeee",
        6
      );
    }
  }
  return { radius: 0 };
}

function buoy(m: Mesh): Built {
  m.moving(Motion.afloat);
  m.round(0.9, -0.3, 0.9, 0.5, "#c4412f");
  m.round(0.9, 0.5, 0.4, 1.3, "#f4f0e8");
  for (const [x, z] of [
    [-0.3, -0.3],
    [0.3, -0.3],
    [0, 0.34],
  ])
    m.beam([x, 1.2, z], [x * 0.3, 2.4, z * 0.3], 0.05, 0.05, "#33312f");
  m.gem([0, 2.65, 0], 0.3, "#ff6a4a", 1.8);
  m.moving(Motion.still);
  return { radius: 0 };
}

/** A shelter on the ice with a lamp, and the hole it was built to watch. */
function icehut(m: Mesh): Built {
  m.box(-1.1, 0, -0.9, 1.1, 1.8, 0.9, "#8d4a38");
  m.roof(-1.1, 1.1, -0.9, 0.9, 1.8, 0.75, "#eef2fb", "#7a3f30");
  m.box(-0.75, 0, -0.96, -0.1, 1.35, -0.9, "#3a2a22");
  m.box(0.25, 0.85, -0.96, 0.8, 1.35, -0.9, "#ffcf7a", 1.1);
  disc(m, [2.4, 0.03, -0.6], 0.55, 0.4, "#17303c");
  m.beam([1.9, 0.1, -0.2], [2.45, 0.9, -0.6], 0.025, 0.02, DARK);
  m.box(1.5, 0, -0.45, 2.0, 0.42, 0.05, TIMBER);
  return { radius: 0 };
}

function sled(m: Mesh, random: Random): Built {
  for (const z of [-0.36, 0.36]) {
    m.beam([-0.9, 0.08, z], [0.8, 0.08, z], 0.045, 0.045, "#a5321f");
    m.beam([0.8, 0.08, z], [1.15, 0.48, z], 0.045, 0.04, "#a5321f");
    for (const x of [-0.6, 0.4]) m.beam([x, 0.08, z], [x, 0.36, z], 0.035, 0.035, DARK);
  }
  for (let z = -0.42; z < 0.4; z += 0.22) m.box(-0.8, 0.36, z, 0.65, 0.42, z + 0.16, "#b98f63");
  m.lump([-0.2, 0.6, 0], [0.45, 0.22, 0.32], random, (up) => shade("#6b7f8f", 0.8 + 0.3 * up), 0.2);
  return { radius: 1.1 };
}

/** A striped balloon adrift, its burner glowing. */
function balloon(m: Mesh, random: Random): Built {
  const rings = [
    [1.1, 0],
    [2.9, 2.2],
    [4.5, 4.8],
    [4.9, 7.2],
    [4.1, 9.4],
    [2.2, 11],
    [0.05, 11.7],
  ];
  const paints = (
    [
      ["#c9452f", "#f3e3c2"],
      ["#2f6f8f", "#f0c14a"],
      ["#7a3f6d", "#f2a65a"],
    ] as const
  )[Math.floor(random() * 3)];
  const sides = 16;
  m.moving(Motion.afloat);
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < sides; i++) {
      const p = (k: number, t: number): P => [
        Math.cos((t / sides) * TAU) * rings[k][0],
        rings[k][1],
        Math.sin((t / sides) * TAU) * rings[k][0],
      ];
      m.quad(p(j, i), p(j + 1, i), p(j + 1, i + 1), p(j, i + 1), paints[(i >> 1) % 2], 0.06);
    }
  for (const [x, z] of [
    [-0.6, -0.6],
    [0.6, -0.6],
    [0.6, 0.6],
    [-0.6, 0.6],
  ])
    m.beam([x * 1.5, 0.1, z * 1.5], [x, -2.4, z], 0.05, 0.05, DARK);
  m.gem([0, -0.7, 0], 0.55, "#ffb347", 1.7);
  m.box(-0.8, -3.5, -0.8, 0.8, -2.4, 0.8, "#8d6a48");
  m.moving(Motion.still);
  return { radius: 0 };
}

/** Sea or meadow birds going round, high over one spot. */
function gulls(m: Mesh, random: Random): Built {
  for (let i = 0; i < 6; i++) {
    const phase = random() * TAU;
    const wide = 5 + random() * 11;
    const lift = (random() - 0.5) * 3.5;
    m.moving(Motion.fly, phase, wide);
    m.lump([0, lift, 0], [0.6, 0.18, 0.18], random, () => "#f4f4f2", 0.02);
    for (const s of [-1, 1]) {
      m.tri([0.32, lift, 0], [-0.08, lift + 0.05, s * 1.05], [-0.36, lift, 0], "#eceff0");
      m.tri(
        [-0.08, lift + 0.05, s * 1.05],
        [-0.42, lift + 0.02, s * 1.8],
        [-0.3, lift, s * 0.55],
        "#8a949c"
      );
    }
  }
  m.moving(Motion.still);
  return { radius: 0 };
}

/** A line of washing between two posts, lifting in the wind. */
function washing(m: Mesh, random: Random): Built {
  for (const x of [-2.4, 2.4]) m.beam([x, -0.3, 0], [x, 2.1, 0], 0.08, 0.07, TIMBER);
  m.beam([-2.4, 2, 0], [2.4, 2, 0], 0.015, 0.015, DARK);
  let x = -2.1;
  for (const colour of ["#f4f0e8", "#b5563a", "#e8d9a8", "#7a93b8", "#f4f0e8"] as const) {
    const w = 0.55 + random() * 0.3;
    const h = 0.7 + random() * 0.55;
    m.moving(Motion.cloth, random() * TAU, 2);
    m.quad([x, 2 - h, 0], [x, 2, 0], [x + w, 2, 0], [x + w, 2 - h, 0], colour);
    x += w + 0.16;
    if (x > 1.6) break;
  }
  m.moving(Motion.still);
  return { radius: 0 };
}

export const PROPS = {
  lamp,
  campfire,
  bivouac,
  ducks,
  heron,
  lilies,
  deer,
  camel,
  palm,
  pool,
  columns,
  ruin,
  well,
  cart,
  hives,
  scarecrow,
  haystack,
  bench,
  signpost,
  mushrooms,
  pumpkins,
  logpile,
  pines,
  cypresses,
  islet,
  stack,
  buoy,
  icehut,
  sled,
  balloon,
  gulls,
  washing,
} satisfies Record<string, (m: Mesh, random: Random, winter: boolean) => Built>;

export type PropName = keyof typeof PROPS;

/** Where each prop wants to be. What is not listed stands on dry, level ground. */
export const AFLOAT: ReadonlySet<string> = new Set([
  "ducks",
  "lilies",
  "islet",
  "stack",
  "buoy",
  "icehut",
]);
export const SHALLOWS: ReadonlySet<string> = new Set(["heron"]);
/** Metres above the ground or water. */
export const ALOFT: Record<string, number> = { balloon: 34, gulls: 8 };
