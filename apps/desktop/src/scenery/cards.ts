const W = 256;
const H = 512;
export const CARDS = 12;

/**
 * Trees painted with many small strokes, side by side in one picture.
 * Red: how much light a stroke catches; green: its own shade; alpha: shape.
 */
export function paintCards(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W * CARDS;
  canvas.height = H;
  const x = canvas.getContext("2d") as CanvasRenderingContext2D;
  let seed = 9;
  const r = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  x.lineCap = "round";
  const ink = (light: number, shade: number) => {
    const l = Math.round(light * 255);
    return `rgb(${l} ${Math.round(shade * 255)} ${l})`;
  };
  for (let k = 0; k < CARDS; k++) {
    const cx = k * W + W / 2;
    x.save();
    x.beginPath();
    x.rect(k * W + 3, 2, W - 6, H - 4);
    x.clip();
    if (k < 4) spruce(x, r, ink, cx, k);
    else if (k < 7) broadleaf(x, r, ink, cx, k);
    else if (k === 7) poplar(x, r, ink, cx);
    else if (k === 8) bush(x, r, ink, cx);
    else if (k === 9) reeds(x, r, cx);
    else if (k === 10) spikes(x, r, ink, cx);
    else birch(x, r, ink, cx);
    x.restore();
  }
  return canvas;
}

type Random = () => number;
type Ink = (light: number, shade: number) => string;

/** Tiers of drooping boughs, dark inside, light only on the tips that face the sun. */
function spruce(x: CanvasRenderingContext2D, r: Random, ink: Ink, cx: number, k: number): void {
  x.fillStyle = ink(0.08, 0.3);
  x.fillRect(cx - 3, 60, 6, H);
  x.beginPath();
  x.moveTo(cx - 1, 3);
  x.lineTo(cx + 5, 80);
  x.lineTo(cx - 5, 80);
  x.fill();
  const thin = [0.92, 0.74, 1, 0.62][k];
  const lean = (r() - 0.5) * 10;
  let y = 14;
  while (y < H - 30) {
    const t = y / H;
    const half = 3 + 112 * t ** 1.05 * thin;
    const gap = 10 + 24 * t;
    for (const pass of [0, 1, 2])
      for (const side of r() < 0.5 ? [-1, 1] : [1, -1]) {
        const reach = half * (0.5 + 0.62 * r()) * [1, 0.94, 0.8][pass];
        const n = [9, 11, 9][pass] + Math.round(t * [14, 16, 12][pass]);
        for (let i = 0; i < n; i++) {
          const u = r() ** 0.8;
          const px = cx + lean * (1 - t) + side * reach * u;
          const py = y + gap * (0.9 * u + 0.5 * r()) + 10 * t * u * u - pass * 3 * t;
          const facing = side < 0 ? 0.3 : 0.02;
          const lit = [
            0.03 + 0.1 * r(),
            0.12 + facing * u + 0.14 * r(),
            0.24 + facing * (0.5 + 0.9 * u) + 0.2 * r(),
          ][pass];
          if (pass === 2 && r() < (side < 0 ? 0.15 : 0.55)) continue;
          x.strokeStyle = ink(Math.min(1, lit), r());
          x.lineWidth = [3.4, 2.6, 1.7][pass] * (0.6 + 0.8 * t);
          x.beginPath();
          x.moveTo(px - side * (1 + 13 * t), py - 2 - 6 * t);
          x.quadraticCurveTo(
            px,
            py - 1,
            px + side * (1 + 12 * t) * (0.5 + r()),
            py + (3 + 11 * t) * (0.4 + r())
          );
          x.stroke();
        }
      }
    y += gap * (0.62 + 0.3 * r());
  }
}

function broadleaf(x: CanvasRenderingContext2D, r: Random, ink: Ink, cx: number, k: number): void {
  x.strokeStyle = ink(0.14, 0.4);
  x.lineWidth = 15;
  x.beginPath();
  x.moveTo(cx, H);
  x.quadraticCurveTo(cx + 5, H * 0.75, cx - 4, H * 0.45);
  x.stroke();
  const lumps: [number, number, number][] = [];
  for (let i = 0; i < 17; i++) {
    const a = r() * 6.28;
    const d = Math.sqrt(r());
    lumps.push([
      cx + Math.cos(a) * d * 72,
      H * 0.4 + Math.sin(a) * d * H * (0.21 + k * 0.012),
      32 + r() * 26,
    ]);
  }
  lumps.sort((a, b) => b[1] - a[1]);
  for (const [lx, ly, lr] of lumps)
    for (let i = 0; i < 330; i++) {
      const a = r() * 6.28;
      const d = Math.sqrt(r()) * lr;
      const dx = Math.cos(a) * d;
      const dy = Math.sin(a) * d * 0.86;
      const up = -dy / lr;
      const left = -dx / lr;
      const light = 0.34 + 0.34 * up + 0.27 * left + r() * 0.2 - 0.1;
      x.fillStyle = ink(Math.max(0.04, Math.min(1, light)), r());
      x.beginPath();
      x.ellipse(lx + dx, ly + dy, 3 + r() * 4, 2 + r() * 2.6, r() * 3, 0, 6.3);
      x.fill();
    }
}

function poplar(x: CanvasRenderingContext2D, r: Random, ink: Ink, cx: number): void {
  for (let i = 0; i < 3800; i++) {
    const t = r();
    const y = 10 + t * (H - 24);
    const w = 74 * Math.sin(Math.min(1, 0.06 + t * 1.12) * Math.PI) ** 0.62 + 6;
    const u = (r() + r() - 1) * w;
    const light = 0.36 - (u / w) * 0.42 + r() * 0.26 - 0.12;
    x.fillStyle = ink(Math.max(0.05, Math.min(1, light)), r());
    x.beginPath();
    x.ellipse(cx + u, y, 3 + r() * 3, 7 + r() * 9, (u / w) * 0.25, 0, 6.3);
    x.fill();
  }
}

// The shaders tell three materials apart by the blue channel: none is blossom, more than red is bark.
const channel = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
const blossom = (light: number, shade: number) => `rgb(${channel(light)} ${channel(shade)} 0)`;
const bark = (light: number, shade: number) =>
  `rgb(${channel(light * 0.45)} ${channel(shade)} ${channel(light)})`;

/** A cushion of small leaves. Painted tall, because it is shown wider than it is high. */
function bush(x: CanvasRenderingContext2D, r: Random, ink: Ink, cx: number): void {
  // Several uneven clumps, so that no two edges match, each lit from the upper left.
  const clumps: [number, number, number][] = [
    [0, -130, 66],
    [-52, -92, 56],
    [56, -86, 52],
    [-16, -232, 46],
    [34, -190, 52],
    [-70, -40, 44],
    [66, -36, 48],
    [2, -60, 66],
  ];
  for (const [ox, oy, size] of clumps)
    for (let i = 0; i < 330; i++) {
      const a = r() * 6.28;
      const d = r() ** 0.42 * (r() < 0.07 ? 1.35 : 1);
      const dx = Math.cos(a) * d * size;
      const dy = Math.sin(a) * d * size * 1.9;
      const y = H + oy + dy;
      if (y > H - 3) continue;
      const light =
        0.34 + 0.4 * (-dy / (size * 1.9)) + 0.24 * (-dx / size) + r() * 0.26 - 0.1 - 0.12 * (1 - d);
      x.fillStyle =
        r() < 0.06 && dy < 0 ? blossom(light + 0.2, r()) : ink(Math.max(0.05, light), r());
      x.beginPath();
      x.ellipse(cx + ox + dx, y, 3 + r() * 4, 6 + r() * 8, r() * 2 - 1, 0, 6.3);
      x.fill();
    }
}

/** Blades from one root, a few of them carrying seed heads. */
function reeds(x: CanvasRenderingContext2D, r: Random, cx: number): void {
  for (let i = 0; i < 46; i++) {
    const lean = (r() - 0.5) * 190;
    const top = 30 + r() * 250 + Math.abs(lean) * 0.7;
    const foot = cx + (r() - 0.5) * 70;
    const light = 0.2 + r() * 0.55;
    x.strokeStyle = `rgb(${channel(light)} ${channel(r())} ${channel(light)})`;
    x.lineWidth = 4 + r() * 5;
    x.beginPath();
    x.moveTo(foot, H);
    x.quadraticCurveTo(foot + lean * 0.25, (H + top) / 2, cx + lean, top);
    x.stroke();
    if (r() < 0.3) {
      x.fillStyle = blossom(light + 0.2, r());
      x.beginPath();
      x.ellipse(cx + lean, top + 26, 7, 30, lean * 0.004, 0, 6.3);
      x.fill();
    }
  }
}

/** Upright stems hung with blossom, leaves at the foot: lupines, foxgloves and their kind. */
function spikes(x: CanvasRenderingContext2D, r: Random, ink: Ink, cx: number): void {
  for (let stem = 0; stem < 6; stem++) {
    const sx = cx + (stem - 2.5) * 34 + (r() - 0.5) * 26;
    const top = 34 + r() * 200;
    const bend = (r() - 0.5) * 56;
    x.strokeStyle = ink(0.3, r());
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(cx + (stem - 2.5) * 10, H);
    x.quadraticCurveTo(sx, H * 0.7, sx + bend, top);
    x.stroke();
    const head = 120 + r() * 90;
    for (let i = 0; i < 24; i++) {
      const t = (i + r()) / 24;
      const side = i % 2 ? 1 : -1;
      const w = 2 + 15 * t * (0.6 + 0.4 * r());
      x.fillStyle = blossom(0.5 - side * 0.2 + r() * 0.3 + 0.2 * (1 - t), r());
      x.beginPath();
      x.ellipse(
        sx + bend * (1 - t) + side * w,
        top + t * head,
        3 + 3 * t + r() * 2,
        4 + 4 * t,
        side * 0.5,
        0,
        6.3
      );
      x.fill();
    }
  }
  for (let i = 0; i < 300; i++) {
    const t = r();
    x.strokeStyle = ink(0.12 + 0.45 * r(), r());
    x.lineWidth = 3 + r() * 4;
    const px = cx + (r() + r() - 1) * 100;
    x.beginPath();
    x.moveTo(px, H - t * 90);
    x.quadraticCurveTo(
      px + (r() - 0.5) * 30,
      H - 40 - t * 130,
      px + (r() - 0.5) * 70,
      H - 30 - t * 150
    );
    x.stroke();
  }
}

/** A white trunk that forks, under a thin crown of small hanging leaves. */
function birch(x: CanvasRenderingContext2D, r: Random, ink: Ink, cx: number): void {
  x.lineCap = "round";
  const limb = (x0: number, y0: number, x1: number, y1: number, width: number) => {
    x.strokeStyle = bark(0.85, 0.2);
    x.lineWidth = width;
    x.beginPath();
    x.moveTo(x0, y0);
    x.quadraticCurveTo((x0 + x1) / 2 + 5, (y0 + y1) / 2, x1, y1);
    x.stroke();
    for (let i = 0; i < width * 1.3; i++) {
      const t = r();
      x.strokeStyle = bark(0.6, 0.9);
      x.lineWidth = 2 + r() * 3;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      x.beginPath();
      x.moveTo(px - width * 0.4 * r(), py);
      x.lineTo(px + width * 0.4 * r(), py + 1);
      x.stroke();
    }
  };
  limb(cx, H, cx - 8, H * 0.3, 17);
  limb(cx - 5, H * 0.56, cx + 55, H * 0.24, 9);
  limb(cx - 7, H * 0.44, cx - 62, H * 0.2, 8);
  for (let c = 0; c < 46; c++) {
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * (0.7 + 0.5 * r());
    const bx = cx + Math.cos(a) * d * 96;
    const by = H * 0.29 + Math.sin(a) * d * H * 0.25;
    const many = 16 + r() * 34;
    for (let i = 0; i < many; i++) {
      const dx = (r() - 0.5) * 30;
      const dy = r() * 46;
      const light =
        0.42 - 0.3 * (dx / 60 + (bx - cx) / 220) - 0.3 * ((by - H * 0.3) / H) + r() * 0.3;
      x.fillStyle = ink(Math.max(0.08, light), r());
      x.beginPath();
      x.ellipse(bx + dx, by + dy, 3 + r() * 3, 4 + r() * 4, r() - 0.5, 0, 6.3);
      x.fill();
    }
  }
}
