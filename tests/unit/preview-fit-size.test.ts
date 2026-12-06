import { describe, expect, it } from "vitest";

import { fitSizeInContainer, zoomedPreviewSize } from "@/lib/preview/fit-size";

describe("fitSizeInContainer", () => {
  it("fits a 16:9 canvas inside a wide container by height", () => {
    expect(fitSizeInContainer(1600, 400, 16 / 9)).toEqual({
      width: 400 * (16 / 9),
      height: 400,
    });
  });

  it("fits a 16:9 canvas inside a tall container by width", () => {
    expect(fitSizeInContainer(800, 900, 16 / 9)).toEqual({
      width: 800,
      height: 800 / (16 / 9),
    });
  });

  it("returns zeros for empty containers and falls back for bad ratios", () => {
    expect(fitSizeInContainer(0, 100, 16 / 9)).toEqual({ width: 0, height: 0 });
    expect(fitSizeInContainer(100, 100, 0).width / fitSizeInContainer(100, 100, 0).height).toBeCloseTo(
      16 / 9,
    );
  });
});

describe("zoomedPreviewSize", () => {
  it("scales the fit size by zoom percent and clamps to 50–150", () => {
    expect(zoomedPreviewSize({ width: 100, height: 50 }, 150)).toEqual({
      width: 150,
      height: 75,
    });
    expect(zoomedPreviewSize({ width: 100, height: 50 }, 10)).toEqual({
      width: 50,
      height: 25,
    });
  });
});
