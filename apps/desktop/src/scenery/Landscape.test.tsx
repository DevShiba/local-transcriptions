import { render } from "@testing-library/react";
import { PlacePicture } from "./Landscape";
import { placeFor } from "./places";
import { scenery } from "./scenery";

describe("PlacePicture", () => {
  // Changing the size of a canvas erases it, so the picture has to be drawn again.
  it("draws again when the same picture changes size", () => {
    const picture = vi.spyOn(scenery, "picture").mockImplementation(() => {});
    const place = placeFor("20261224-call");
    const view = render(<PlacePicture place={place} width={148} height={92} />);
    view.rerender(<PlacePicture place={place} width={46} height={30} />);
    expect(picture).toHaveBeenCalledTimes(2);
    picture.mockRestore();
  });

  // A long row of recordings would otherwise hold up the start with pictures nobody sees.
  it("is drawn only once it comes into sight", () => {
    let see: (isIntersecting: boolean) => void = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          see = (isIntersecting) => callback([{ isIntersecting }]);
        }
        observe() {}
        disconnect() {}
      }
    );
    const picture = vi.spyOn(scenery, "picture").mockImplementation(() => {});

    render(<PlacePicture place={placeFor("20261224-call")} />);
    expect(picture).not.toHaveBeenCalled();
    see(true);
    expect(picture).toHaveBeenCalledTimes(1);

    picture.mockRestore();
    vi.unstubAllGlobals();
  });
});
