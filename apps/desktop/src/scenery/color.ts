export type RGB = [number, number, number];

const linear = (value: number) => {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** sRGB bytes of a "#rrggbb" colour. */
export const bytes = (hex: string): RGB => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** The same colour in linear light, as the shaders want it. */
export const rgb = (hex: string): RGB => bytes(hex).map(linear) as RGB;

export const blend = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
