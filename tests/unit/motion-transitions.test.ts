import { describe, expect, it } from "vitest";

import { evaluateComposition } from "@/lib/composition/evaluation";
import {
  addKeyframeAt,
  applyTransitionType,
  deleteKeyframe,
  previousVisualClip,
  removeTransition,
  updateClipMotion,
  updateKeyframe,
  updateTransition,
} from "@/lib/composition/motion-edit";
import { createDefaultMotion, createKeyframe } from "@/lib/composition/motion";
import {
  serializeComposition,
  parseCompositionJson,
} from "@/lib/composition/schema";
import {
  addImageClip,
  addVideoClip,
  updateClip,
} from "@/lib/composition/timeline";
import { createTransition } from "@/lib/composition/transitions";

import { createTestComposition } from "./helpers/project";

describe("motion and transitions for image and video clips", () => {
  it("applies entrance and exit animations to image and video clips", () => {
    let comp = createTestComposition();
    const image = addImageClip(comp, {
      mediaId: "img-1",
      label: "Still",
      trackId: "track-images",
      durationMs: 2000,
    });
    comp = updateClipMotion(image.composition, image.clip.id, (motion) => ({
      ...motion,
      entrance: { preset: "fade-in", durationMs: 500, delayMs: 0, easing: "linear" },
      exit: { preset: "fade-out", durationMs: 500, delayMs: 0, easing: "linear" },
    }));

    const video = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "Clip",
      trackId: "track-videos",
      sourceDurationMs: 3000,
      hasAudioStream: true,
      startMs: 2000,
    });
    comp = updateClipMotion(video.composition, video.clip.id, (motion) => ({
      ...motion,
      entrance: { preset: "zoom-in", durationMs: 600, delayMs: 0, easing: "linear" },
      exit: { preset: "slide-out-left", durationMs: 600, delayMs: 0, easing: "linear" },
    }));

    const imageStart = evaluateComposition(comp, 50);
    const imageLayer = imageStart.layers.find((layer) => layer.clip.id === image.clip.id);
    expect(imageLayer?.state.opacity).toBeLessThan(0.2);

    const imageMid = evaluateComposition(comp, 1000);
    const imageMidLayer = imageMid.layers.find((layer) => layer.clip.id === image.clip.id);
    expect(imageMidLayer?.state.opacity).toBeCloseTo(1, 1);

    const videoStart = evaluateComposition(comp, 2050);
    const videoLayer = videoStart.layers.find((layer) => layer.clip.id === video.clip.id);
    expect(videoLayer?.state.scaleX).toBeLessThan(1);
  });

  it("supports per-track transitions without inventing invalid durations", () => {
    let comp = createTestComposition();
    // Cross-track image→video pairs are not transition-adjacent in v0.2.
    const image = addImageClip(comp, {
      mediaId: "img-1",
      label: "A",
      trackId: "track-images",
      durationMs: 1500,
    });
    comp = image.composition;
    const otherTrack = addVideoClip(comp, {
      mediaId: "vid-cross",
      label: "Other track",
      trackId: "track-videos",
      sourceDurationMs: 1500,
      hasAudioStream: false,
      startMs: 1500,
    });
    comp = otherTrack.composition;
    expect(previousVisualClip(comp, otherTrack.clip.id)).toBeNull();

    // Same-track sequential videos can transition.
    const first = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "B1",
      trackId: "track-videos",
      sourceDurationMs: 1500,
      hasAudioStream: false,
    });
    comp = first.composition;
    const second = addVideoClip(comp, {
      mediaId: "vid-2",
      label: "B2",
      trackId: "track-videos",
      sourceDurationMs: 1500,
      hasAudioStream: false,
    });
    comp = second.composition;

    expect(previousVisualClip(comp, second.clip.id)?.id).toBe(first.clip.id);

    const applied = applyTransitionType(comp, second.clip.id, "cross-dissolve");
    expect(applied.applied).toBe(true);
    comp = applied.composition;

    const tooLong = updateTransition(comp, second.clip.id, { durationMs: 10_000 });
    expect(tooLong.applied).toBe(false);
    expect(tooLong.message).toMatch(/cannot exceed/i);

    const midMs = second.clip.startMs + 250;
    const mid = evaluateComposition(comp, midMs);
    expect(mid.transition?.type).toBe("cross-dissolve");
    expect(mid.layers.some((layer) => layer.role === "outgoing")).toBe(true);

    comp = removeTransition(comp, second.clip.id);
    expect(evaluateComposition(comp, midMs).transition).toBeNull();
  });

  it("edits keyframes, persists them, and keeps undoable composition updates serializable", () => {
    let comp = createTestComposition();
    const added = addImageClip(comp, {
      mediaId: "img-1",
      label: "Keyed",
      trackId: "track-images",
      durationMs: 2000,
    });
    comp = added.composition;

    const created = addKeyframeAt(comp, added.clip.id, "opacity", 0, { value: 20, easing: "linear" });
    expect(created.keyframeId).toBeTruthy();
    comp = created.composition;
    const end = addKeyframeAt(comp, added.clip.id, "opacity", 1000, { value: 100, easing: "linear" });
    comp = end.composition;

    const moved = updateKeyframe(comp, added.clip.id, end.keyframeId!, { timeMs: 1200 });
    expect(moved.message).toBeNull();
    expect(moved.keyframeId).toBe(end.keyframeId);
    comp = moved.composition;

    const frame = evaluateComposition(comp, added.clip.startMs + 600);
    const layer = frame.layers.find((item) => item.clip.id === added.clip.id);
    expect(layer?.state.opacity).toBeGreaterThan(0.4);
    expect(layer?.state.opacity).toBeLessThan(0.8);

    const json = serializeComposition(comp);
    const restored = parseCompositionJson(json, {
      projectId: "prj_test",
      projectName: "Test project",
      width: 1920,
      height: 1080,
      frameRate: 30,
      aspectRatio: "16:9",
    });
    const clip = restored.tracks
      .flatMap((track) => track.clips)
      .find((item) => item.id === added.clip.id);
    expect(clip && (clip.type === "image" || clip.type === "video") && clip.motion.keyframes).toHaveLength(
      2,
    );

    comp = deleteKeyframe(comp, added.clip.id, created.keyframeId!);
    const afterDelete = evaluateComposition(comp, added.clip.startMs);
    const remaining = afterDelete.layers.find((item) => item.clip.id === added.clip.id);
    // With only the later keyframe, the first value holds before it.
    expect(remaining?.state.opacity).toBeCloseTo(1, 1);
  });

  it("rejects transitions when clips are not adjacent", () => {
    let comp = createTestComposition();
    const first = addImageClip(comp, {
      mediaId: "img-1",
      label: "A",
      trackId: "track-images",
      durationMs: 1000,
    });
    comp = first.composition;
    const second = addImageClip(comp, {
      mediaId: "img-2",
      label: "B",
      trackId: "track-images",
      durationMs: 1000,
      startMs: 2000,
    });
    // Force a gap by rewriting start after add (add may append contiguously).
    comp = updateClip(second.composition, second.clip.id, {
      startMs: 2500,
      transition: createTransition("none"),
      motion: createDefaultMotion(),
    });

    const result = applyTransitionType(comp, second.clip.id, "wipe");
    expect(result.applied).toBe(false);
    expect(result.message).toMatch(/back to back|ends exactly/i);
  });

  it("evaluates video-to-video and image-to-image transitions", () => {
    let comp = createTestComposition();
    const a = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "V1",
      trackId: "track-videos",
      sourceDurationMs: 1200,
      hasAudioStream: false,
    });
    comp = a.composition;
    const b = addVideoClip(comp, {
      mediaId: "vid-2",
      label: "V2",
      trackId: "track-videos",
      sourceDurationMs: 1200,
      hasAudioStream: false,
      startMs: 1200,
    });
    comp = updateClip(b.composition, b.clip.id, {
      startMs: 1200,
      transition: createTransition("slide-left", 400),
    });

    const mid = evaluateComposition(comp, 1400);
    expect(mid.transition?.type).toBe("slide-left");

    let images = createTestComposition();
    const i1 = addImageClip(images, {
      mediaId: "img-1",
      label: "I1",
      trackId: "track-images",
      durationMs: 1000,
    });
    images = i1.composition;
    const i2 = addImageClip(images, {
      mediaId: "img-2",
      label: "I2",
      trackId: "track-images",
      durationMs: 1000,
    });
    images = updateClip(i2.composition, i2.clip.id, {
      transition: createTransition("fade-black", 400),
      motion: {
        ...createDefaultMotion(),
        keyframes: [createKeyframe("rotation", 0, 0), createKeyframe("rotation", 400, 20)],
      },
    });
    const fade = evaluateComposition(images, i2.clip.startMs + 100);
    expect(fade.transition?.type).toBe("fade-black");
    expect(fade.backdrops.some((item) => item.color === "black")).toBe(true);
  });
});
