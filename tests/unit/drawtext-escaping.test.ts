import { describe, expect, it } from "vitest";

import { escapeDrawtext } from "@/lib/export/render-plan";

// Expected values were verified by rendering through ffmpeg 5.1 (ffmpeg.wasm):
// an apostrophe previously failed the whole export, a newline printed a literal "n",
// and "%" silently rendered no text.
describe("escapeDrawtext", () => {
  it("escapes an apostrophe through both filter parse levels", () => {
    expect(escapeDrawtext("It's")).toBe("It'\\\\\\''s");
  });

  it("escapes colons and backslashes", () => {
    expect(escapeDrawtext("a:b")).toBe("a\\:b");
    expect(escapeDrawtext("a\\b")).toBe("a\\\\b");
  });

  it("keeps real newlines so multi-line text breaks lines", () => {
    expect(escapeDrawtext("A\nB")).toBe("A\nB");
  });

  it("leaves percent signs alone (drawtext expansion is disabled in the plan)", () => {
    expect(escapeDrawtext("50% off")).toBe("50% off");
  });
});
