import { describe, expect, it } from "vitest";

import {
  clampTrimRange,
  pixelToSourceMs,
  slideTrimRange,
  sourceMsToPercent,
} from "@/features/trimming/trim-bar-math";

describe("trim bar math", () => {
  it("maps pixel offsets to source milliseconds", () => {
    expect(pixelToSourceMs(100, 100, 200, 10_000)).toBe(0);
    expect(pixelToSourceMs(200, 100, 200, 10_000)).toBe(5_000);
    expect(pixelToSourceMs(300, 100, 200, 10_000)).toBe(10_000);
    expect(pixelToSourceMs(50, 100, 200, 10_000)).toBe(0);
    expect(pixelToSourceMs(400, 100, 200, 10_000)).toBe(10_000);
  });

  it("converts source ms to a 0–100 percentage", () => {
    expect(sourceMsToPercent(0, 10_000)).toBe(0);
    expect(sourceMsToPercent(2_500, 10_000)).toBe(25);
    expect(sourceMsToPercent(10_000, 10_000)).toBe(100);
    expect(sourceMsToPercent(12_000, 10_000)).toBe(100);
  });

  it("clamps and frame-snaps trim ranges", () => {
    const range = clampTrimRange(-100, 50_000, 3_000, 30);
    expect(range.sourceInMs).toBe(0);
    expect(range.sourceOutMs).toBe(3_000);

    const short = clampTrimRange(1_000, 1_100, 5_000, 30);
    expect(short.sourceOutMs - short.sourceInMs).toBeGreaterThanOrEqual(250);
  });

  it("slides a kept range without changing its length", () => {
    const slid = slideTrimRange(1_000, 2_000, 500, 5_000, 30);
    expect(slid.sourceOutMs - slid.sourceInMs).toBe(1_000);
    expect(slid.sourceInMs).toBeGreaterThanOrEqual(0);
    expect(slid.sourceOutMs).toBeLessThanOrEqual(5_000);

    const pastEnd = slideTrimRange(3_500, 4_500, 2_000, 5_000, 30);
    expect(pastEnd.sourceOutMs).toBe(5_000);
    expect(pastEnd.sourceOutMs - pastEnd.sourceInMs).toBe(1_000);
  });
});
