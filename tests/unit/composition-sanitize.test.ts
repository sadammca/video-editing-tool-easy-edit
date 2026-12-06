import { describe, expect, it } from "vitest";

import { clearBackgroundSettings, dropDanglingBackground } from "@/lib/composition/sanitize";
import { validateComposition } from "@/lib/composition/validation";
import { addImageClip, normalizeComposition } from "@/lib/composition/timeline";

import { createMediaReference, createTestComposition } from "./helpers/project";

describe("dropDanglingBackground", () => {
  const image = createMediaReference("img-1");
  const withClip = addImageClip(createTestComposition(), {
    mediaId: image.id,
    label: "Scene",
    trackId: "track-images",
  }).composition;
  const withBackground = (mediaId: string | null, type: "image" | "video" | "solid") => ({
    ...withClip,
    background: { ...withClip.background, type, mediaId },
  });

  it("turns a background whose media was removed into a solid one", () => {
    const composition = withBackground("gone", "image");
    expect(validateComposition(composition, [image]).valid).toBe(false);

    const repaired = dropDanglingBackground(composition, [image]);
    expect(repaired.background.type).toBe("solid");
    expect(repaired.background.mediaId).toBeNull();
    expect(validateComposition(repaired, [image]).valid).toBe(true);
  });

  it("clears an image/video background that has no media selected", () => {
    const composition = withBackground(null, "video");
    const repaired = dropDanglingBackground(composition, [image]);
    expect(repaired.background).toEqual(clearBackgroundSettings());
  });

  it("returns the same object when nothing is dangling", () => {
    const solid = withBackground(null, "solid");
    expect(dropDanglingBackground(solid, [image])).toBe(solid);

    const linked = withBackground(image.id, "image");
    expect(dropDanglingBackground(linked, [image])).toBe(linked);
  });

  it("keeps a background whose file is missing so it can be relinked", () => {
    const missing = createMediaReference("bg-1", "image", { availability: "missing" });
    const composition = withBackground(missing.id, "image");
    expect(dropDanglingBackground(composition, [image, missing])).toBe(composition);
  });

  it("normalizeComposition keeps a pending image/video type while media is chosen", () => {
    const composition = withBackground(null, "image");
    const normalized = normalizeComposition(composition);
    expect(normalized.background.type).toBe("image");
    expect(normalized.background.mediaId).toBeNull();
  });
});
