import { describe, expect, it } from "vitest";

import { parseHexColor } from "@/lib/composition/color";

describe("parseHexColor", () => {
  it("accepts 6- and 3-digit codes with or without #, normalised to #rrggbb", () => {
    expect(parseHexColor("#E13737")).toBe("#e13737");
    expect(parseHexColor("e13737")).toBe("#e13737");
    expect(parseHexColor("  #F00 ")).toBe("#ff0000");
    expect(parseHexColor("0af")).toBe("#00aaff");
  });

  it("rejects anything that is not a hex colour", () => {
    for (const bad of ["", "#", "#12", "#12345", "#1234567", "red", "#gggggg", "#fff;movie=x"]) {
      expect(parseHexColor(bad)).toBeNull();
    }
  });
});
