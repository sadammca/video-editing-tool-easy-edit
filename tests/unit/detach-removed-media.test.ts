import { describe, expect, it } from "vitest";

import { detachRemovedMedia } from "@/lib/composition/sanitize";
import { addImageClip } from "@/lib/composition/timeline";

import { createMediaReference, createTestComposition } from "./helpers/project";

describe("detachRemovedMedia", () => {
  it("removes timeline clips that used the deleted media id", () => {
    let composition = createTestComposition();
    const added = addImageClip(composition, {
      mediaId: "img-1",
      label: "sunset.png",
      trackId: "track-images",
      durationMs: 3000,
    });
    composition = added.composition;
    expect(
      composition.tracks.find((track) => track.kind === "image")?.clips,
    ).toHaveLength(1);

    const remaining = [createMediaReference("img-2", "image")];
    const next = detachRemovedMedia(composition, new Set(["img-1"]), remaining);

    expect(next.tracks.find((track) => track.kind === "image")?.clips).toEqual([]);
  });

  it("clears a media background when that media is removed", () => {
    const composition = createTestComposition({
      background: {
        type: "image",
        color: "#101114",
        opacity: 100,
        mediaId: "img-bg",
        fit: "cover",
        scale: 100,
        x: 0,
        y: 0,
        blur: 0,
      },
    });
    const next = detachRemovedMedia(composition, new Set(["img-bg"]), []);
    expect(next.background.type).toBe("solid");
    expect(next.background.mediaId).toBeNull();
  });
});
