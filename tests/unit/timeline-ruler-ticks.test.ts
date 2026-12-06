import { describe, expect, it } from "vitest";

import { buildRulerTicks, chooseMajorStepSeconds } from "@/lib/timeline/ruler-ticks";

describe("chooseMajorStepSeconds", () => {
  it("picks 2s steps near the default 50px/s zoom (labels ~100px apart)", () => {
    expect(chooseMajorStepSeconds(50)).toBe(2);
  });

  it("picks finer steps when zoomed in", () => {
    expect(chooseMajorStepSeconds(200)).toBe(0.5);
  });

  it("picks a usable step when zoomed out", () => {
    expect(chooseMajorStepSeconds(25)).toBe(2);
  });
});

describe("buildRulerTicks", () => {
  it("includes major labels and minor ticks across the duration", () => {
    const ticks = buildRulerTicks(8, 50);
    const majors = ticks.filter((tick) => tick.major);
    expect(majors.length).toBeGreaterThan(3);
    expect(majors[0]?.second).toBe(0);
    expect(ticks.some((tick) => !tick.major)).toBe(true);
    expect(ticks.at(-1)?.second).toBeGreaterThanOrEqual(8);
  });
});
