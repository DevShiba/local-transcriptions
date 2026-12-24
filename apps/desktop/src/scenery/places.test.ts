import { Ground } from "./ground";
import { layout, PLANT } from "./layout";
import { STRIDE } from "./mesh";
import { placeFor } from "./places";
import { GH, GW } from "./shaders/common";

/** Ground that is level everywhere, at `height` metres. */
function level(height: number): Ground {
  const texels = new Float32Array(GW * GH * 4);
  for (let i = 0; i < texels.length; i += 4) texels[i] = height;
  return new Ground(texels);
}

const keys = Array.from({ length: 200 }, (_, i) => `recording-${i}`);
const lake = keys.map(placeFor).find((p) => p.kind === 0 && p.things?.length);

describe("placeFor", () => {
  it("gives a recording the same place every time and others a different one", () => {
    const first = placeFor("20261224-meeting-1a2b3c4d");
    expect(structuredClone(placeFor("20261224-meeting-1a2b3c4d"))).toEqual(structuredClone(first));
    expect(new Set(keys.map((k) => placeFor(k).seed)).size).toBeGreaterThan(150);
  });
});

describe("layout", () => {
  it("builds and plants nothing on ground that is under water", () => {
    if (!lake) throw new Error("no lake among the sample places");
    const drowned = layout(lake, level((lake.water ?? 0) - 10));
    expect(drowned.plants.length / PLANT).toBe(0);
    expect(drowned.chimneys.every((v) => v === 0)).toBe(true);
  });

  it("lays out a dry place with finite numbers only", () => {
    if (!lake) throw new Error("no lake among the sample places");
    const dry = layout(lake, level(0));
    expect(dry.mesh.length % STRIDE).toBe(0);
    expect(dry.plants.length).toBeGreaterThan(0);
    for (const part of [dry.mesh, dry.plants, dry.shadows, dry.chimneys])
      expect(part.every(Number.isFinite)).toBe(true);
  });
});
