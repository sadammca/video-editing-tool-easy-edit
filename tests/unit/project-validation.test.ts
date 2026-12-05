import { describe, expect, it } from "vitest";

import {
  computeDimensions,
  PROJECT_NAME_MAX_LENGTH,
  validateProjectDraft,
} from "@/lib/utilities/project-validation";

const validDraft = {
  name: "My project",
  aspectRatio: "16:9" as const,
  resolution: "1080p" as const,
  fps: 30 as const,
};

describe("validateProjectDraft", () => {
  it("accepts a valid draft", () => {
    expect(validateProjectDraft(validDraft)).toEqual({ valid: true, errors: {} });
  });

  it("trims the name for validation but not for the draft itself", () => {
    expect(validateProjectDraft({ ...validDraft, name: "   " }).valid).toBe(false);
    expect(validateProjectDraft({ ...validDraft, name: "  Reel  " }).valid).toBe(true);
  });

  it("rejects names longer than the maximum", () => {
    const result = validateProjectDraft({
      ...validDraft,
      name: "a".repeat(PROJECT_NAME_MAX_LENGTH + 1),
    });
    expect(result.valid).toBe(false);
    expect(result.errors.name).toContain(String(PROJECT_NAME_MAX_LENGTH));
  });

  it("rejects path and control characters", () => {
    expect(validateProjectDraft({ ...validDraft, name: "bad/name" }).valid).toBe(false);
    expect(validateProjectDraft({ ...validDraft, name: "bad:name" }).valid).toBe(false);
  });
});

describe("computeDimensions", () => {
  it("computes landscape dimensions", () => {
    expect(computeDimensions("16:9", 1080)).toEqual({ width: 1920, height: 1080 });
    expect(computeDimensions("4:3", 720)).toEqual({ width: 960, height: 720 });
  });

  it("computes portrait dimensions", () => {
    expect(computeDimensions("9:16", 1080)).toEqual({ width: 1080, height: 1920 });
    expect(computeDimensions("4:5", 1080)).toEqual({ width: 1080, height: 1350 });
  });

  it("computes square dimensions", () => {
    expect(computeDimensions("1:1", 1080)).toEqual({ width: 1080, height: 1080 });
  });
});
