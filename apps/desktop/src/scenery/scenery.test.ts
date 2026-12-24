import { placeFor } from "./places";
import { Scenery } from "./scenery";

it("keeps a small picture queued while there is nothing to draw with", () => {
  const scenery = new Scenery() as unknown as {
    picture: Scenery["picture"];
    shoot: () => void;
    shots: unknown[];
  };
  scenery.picture({ place: placeFor("a"), into: document.createElement("canvas"), day: 1 });
  scenery.shoot();
  expect(scenery.shots).toHaveLength(1);
});

it("draws a small picture too big for the window at a size that fits, and goes on to the next", () => {
  const sizes: { width: number; height: number }[] = [];
  const scenery = new Scenery() as unknown as {
    picture: Scenery["picture"];
    shoot: () => void;
    shots: unknown[];
    canvas: { width: number; height: number };
    renderer: {
      prepare: (frame: unknown, size: { width: number; height: number }) => boolean;
      picture: () => void;
    };
  };
  scenery.canvas = { width: 1280, height: 800 };
  scenery.renderer = {
    prepare: (_, size) => {
      sizes.push(size);
      return true;
    },
    picture: () => {},
  };
  for (const [width, height] of [
    [945, 420],
    [207, 129],
  ]) {
    const into = Object.assign(document.createElement("canvas"), { width, height });
    scenery.picture({ place: placeFor("a"), into, day: 1 });
  }
  scenery.shoot();
  scenery.shoot();
  expect(scenery.shots).toHaveLength(0);
  expect(sizes).toEqual([
    { width: 1280, height: 569 },
    { width: 290, height: 181 },
  ]);
});
