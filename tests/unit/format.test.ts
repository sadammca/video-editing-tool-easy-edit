import { describe, expect, it } from "vitest";

import { formatProjectDate, formatResolution, formatTimecode } from "@/lib/utilities/format";

describe("formatTimecode", () => {
  it("formats sub-hour durations as mm:ss", () => {
    expect(formatTimecode(0)).toBe("00:00");
    expect(formatTimecode(5_000)).toBe("00:05");
    expect(formatTimecode(65_000)).toBe("01:05");
  });

  it("formats hour-long durations as hh:mm:ss", () => {
    expect(formatTimecode(3_600_000)).toBe("01:00:00");
    expect(formatTimecode(3_725_000)).toBe("01:02:05");
  });

  it("clamps negative values to zero", () => {
    expect(formatTimecode(-5_000)).toBe("00:00");
  });
});

describe("formatResolution", () => {
  it("joins dimensions with a multiplication sign", () => {
    expect(formatResolution(1920, 1080)).toBe("1920×1080");
  });
});

describe("formatProjectDate", () => {
  it("returns a dash for invalid dates", () => {
    expect(formatProjectDate("not-a-date")).toBe("—");
  });
});
