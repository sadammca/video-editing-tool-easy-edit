import { describe, expect, it } from "vitest";

import {
  ANIMATION_PRESETS,
  animationProgress,
  applyAnimation,
  evaluateImageTransform,
  resetAnimation,
} from "@/lib/composition/animation";
import { MIN_CLIP_DURATION_MS } from "@/lib/composition/defaults";
import { audioGainAt, evaluateComposition } from "@/lib/composition/evaluation";
import {
  migrateCompositionPayload,
  parseCompositionJson,
  serializeComposition,
} from "@/lib/composition/schema";
import {
  addAudioClip,
  addImageClip,
  addLogoClip,
  addShapeClip,
  addTextClip,
  addVideoClip,
  duplicateClip,
  moveClip,
  removeClip,
  removeClips,
  reorderClip,
  resizeClip,
  splitClip,
  timelineDurationMs,
  updateClip,
} from "@/lib/composition/timeline";
import { createTransition } from "@/lib/composition/transitions";
import { validateComposition } from "@/lib/composition/validation";
import type { ShapeClip } from "@/types/composition";

import { createMediaReference, createTestComposition } from "./helpers/project";

describe("composition timeline operations", () => {
  it("adds, resizes, reorders, duplicates, splits, and removes image clips", () => {
    let comp = createTestComposition();
    const first = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene 1",
      trackId: "track-images",
      durationMs: 4000,
    });
    comp = first.composition;
    const second = addImageClip(comp, {
      mediaId: "img-2",
      label: "Scene 2",
      trackId: "track-images",
      durationMs: 2000,
    });
    comp = second.composition;

    expect(timelineDurationMs(comp)).toBe(6000);
    expect(second.clip.startMs).toBe(4000);

    // Reorder second clip before first
    comp = reorderClip(comp, second.clip.id, 0);
    const reordered = comp.tracks[0]!.clips;
    expect(reordered[0]!.id).toBe(second.clip.id);
    expect(reordered[0]!.startMs).toBe(0);
    expect(reordered[1]!.id).toBe(first.clip.id);
    expect(reordered[1]!.startMs).toBe(2000);

    // Resize first (now at index 1) with negative invalid duration -> clamped to MIN_CLIP_DURATION_MS
    comp = resizeClip(comp, first.clip.id, -500);
    expect(comp.tracks[0]!.clips[1]!.durationMs).toBe(MIN_CLIP_DURATION_MS);

    // Duplicate clip
    const dup = duplicateClip(comp, second.clip.id);
    expect(dup.clip).not.toBeNull();
    comp = dup.composition;
    expect(comp.tracks[0]!.clips).toHaveLength(3);

    // Split clip
    const split = splitClip(comp, second.clip.id, 1000);
    expect(split.secondClipId).not.toBeNull();
    comp = split.composition;
    expect(comp.tracks[0]!.clips).toHaveLength(4);

    // Remove first clip on image track compacts sequence back to 0ms
    const headId = comp.tracks[0]!.clips[0]!.id;
    comp = removeClip(comp, headId);
    expect(comp.tracks[0]!.clips[0]!.startMs).toBe(0);

    // Bulk remove
    const idsToRemove = comp.tracks[0]!.clips.slice(0, 2).map((c) => c.id);
    comp = removeClips(comp, idsToRemove);
    expect(comp.tracks[0]!.clips).toHaveLength(1);
    expect(comp.tracks[0]!.clips[0]!.startMs).toBe(0);
  });

  it("moves non-image clips without overlap and clamps transition duration on short clips", () => {
    let comp = createTestComposition();
    const img1 = addImageClip(comp, {
      mediaId: "img-1",
      label: "Short",
      trackId: "track-images",
      durationMs: 1000,
    });
    comp = img1.composition;
    const img2 = addImageClip(comp, {
      mediaId: "img-2",
      label: "Long",
      trackId: "track-images",
      durationMs: 4000,
    });
    comp = img2.composition;

    // Set a 2500ms transition on img2, which exceeds previous clip duration (1000ms) -> normalized to 1000ms
    comp = updateClip(comp, img2.clip.id, {
      transition: { ...createTransition("cross-dissolve", 2500) },
    });
    const updatedImg2 = comp.tracks[0]!.clips.find((c) => c.id === img2.clip.id);
    expect(updatedImg2?.type === "image" && updatedImg2.transition.durationMs).toBe(1000);

    // Text clip move
    const txt = addTextClip(comp, { trackId: "track-text", startMs: 0, durationMs: 1500 });
    comp = moveClip(txt.composition, txt.clip.id, 2000);
    expect(comp.tracks.find((t) => t.kind === "text")!.clips[0]!.startMs).toBe(2000);
  });

  it("keeps logos as overlays so they never pad the timeline with black", () => {
    let comp = createTestComposition();
    const scene = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene",
      trackId: "track-images",
      durationMs: 4000,
    });
    comp = scene.composition;
    expect(timelineDurationMs(comp)).toBe(4000);

    const first = addLogoClip(comp, {
      mediaId: "logo-1",
      label: "Brand",
      trackId: "track-logos",
    });
    comp = first.composition;
    expect(first.clip.startMs).toBe(0);
    expect(first.clip.durationMs).toBe(4000);
    expect(timelineDurationMs(comp)).toBe(4000);

    // A second logo stacks on top instead of appending after the first.
    const second = addLogoClip(comp, {
      mediaId: "logo-2",
      label: "Mark",
      trackId: "track-logos",
    });
    comp = second.composition;
    const logos = comp.tracks.find((track) => track.kind === "logo")!.clips;
    expect(logos).toHaveLength(2);
    expect(logos.every((clip) => clip.startMs === 0)).toBe(true);
    expect(timelineDurationMs(comp)).toBe(4000);

    // Overlong logo durations are clamped to the last scene so export never pads black.
    comp = resizeClip(comp, first.clip.id, 20_000);
    const clamped = comp.tracks.find((track) => track.kind === "logo")!.clips.find(
      (clip) => clip.id === first.clip.id,
    )!;
    expect(clamped.durationMs).toBe(4000);
    expect(timelineDurationMs(comp)).toBe(4000);

    // Longer audio is clipped to the scene length so the timeline does not show
    // unused source (e.g. 4s video + 12s music → 4s audio clip).
    const audio = addAudioClip(comp, {
      mediaId: "aud-1",
      label: "Music",
      trackId: "track-audio",
      sourceDurationMs: 12_000,
    });
    comp = audio.composition;
    expect(audio.clip.durationMs).toBe(4000);
    expect(audio.clip.sourceDurationMs).toBe(12_000);
    expect(audio.clip.trimStartMs).toBe(0);
    expect(timelineDurationMs(comp)).toBe(4000);
  });

  it("keeps full audio length when there is no video or image scene yet", () => {
    let comp = createTestComposition();
    const audio = addAudioClip(comp, {
      mediaId: "aud-1",
      label: "Music",
      trackId: "track-audio",
      sourceDurationMs: 66_000,
    });
    comp = audio.composition;
    expect(audio.clip.durationMs).toBe(66_000);
    expect(timelineDurationMs(comp)).toBe(66_000);
  });

  it("imports only as much audio as the existing video duration", () => {
    let comp = createTestComposition();
    comp = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "Clip",
      trackId: "track-videos",
      sourceDurationMs: 11_000,
    }).composition;
    expect(timelineDurationMs(comp)).toBe(11_000);

    const audio = addAudioClip(comp, {
      mediaId: "aud-1",
      label: "Bed",
      trackId: "track-audio",
      sourceDurationMs: 66_000,
    });
    expect(audio.clip.durationMs).toBe(11_000);
    expect(audio.clip.sourceDurationMs).toBe(66_000);
    expect(timelineDurationMs(audio.composition)).toBe(11_000);
  });
});

describe("image animation engine", () => {
  it("evaluates every animation preset deterministically across seek points", () => {
    const comp = createTestComposition();
    const { clip } = addImageClip(comp, {
      mediaId: "img-1",
      label: "Animated",
      trackId: "track-images",
      durationMs: 4000,
    });

    for (const preset of ANIMATION_PRESETS) {
      const animated = {
        ...clip,
        animation: { ...clip.animation, preset: preset.value, easing: "linear" as const },
      };
      const atStart = evaluateImageTransform(animated, 0);
      const atMid = evaluateImageTransform(animated, 2000);
      const atEnd = evaluateImageTransform(animated, 4000);

      // Seeking twice to the same timestamp yields identical values.
      expect(evaluateImageTransform(animated, 2000)).toEqual(atMid);

      if (preset.value === "ken-burns-in") {
        expect(atEnd.scale).toBeGreaterThan(atStart.scale);
      } else if (preset.value === "ken-burns-out") {
        expect(atStart.scale).toBeGreaterThan(atEnd.scale);
      } else if (preset.value === "pan-left") {
        expect(atStart.x).toBeGreaterThan(atEnd.x);
      } else if (preset.value === "pan-right") {
        expect(atEnd.x).toBeGreaterThan(atStart.x);
      } else if (preset.value === "pan-up") {
        expect(atStart.y).toBeGreaterThan(atEnd.y);
      } else if (preset.value === "pan-down") {
        expect(atEnd.y).toBeGreaterThan(atStart.y);
      } else if (preset.value === "fade-in") {
        expect(atStart.opacity).toBe(0);
        expect(atEnd.opacity).toBe(100);
      } else if (preset.value === "fade-out") {
        expect(atStart.opacity).toBe(100);
        expect(atEnd.opacity).toBe(0);
      } else if (preset.value === "slide-in") {
        expect(atStart.x).toBeLessThan(atEnd.x);
        expect(atEnd.opacity).toBe(100);
      } else if (preset.value === "slide-out") {
        expect(atEnd.x).toBeGreaterThan(atStart.x);
        expect(atEnd.opacity).toBe(0);
      } else if (preset.value === "scale-in") {
        expect(atEnd.scale).toBeGreaterThan(atStart.scale);
      } else if (preset.value === "scale-out") {
        expect(atStart.scale).toBeGreaterThan(atEnd.scale);
      }
    }
  });

  it("supports custom pan/zoom, easing, speed, and reset", () => {
    const comp = createTestComposition();
    const { clip } = addImageClip(comp, {
      mediaId: "img-1",
      label: "Custom",
      trackId: "track-images",
      durationMs: 4000,
    });
    const customClip = {
      ...clip,
      animation: {
        preset: "custom-pan-zoom" as const,
        durationMs: 2000,
        speed: 2,
        easing: "ease-in" as const,
        custom: {
          startScale: 100,
          endScale: 150,
          startX: -10,
          endX: 10,
          startY: 5,
          endY: -5,
        },
      },
    };
    // At 500ms with duration 2000ms and speed 2 => raw = 0.5, ease-in = 0.25
    expect(animationProgress(customClip, 500)).toBeCloseTo(0.25, 4);
    const t = applyAnimation(customClip.transform, customClip.animation, 0.5);
    expect(t.scale).toBeCloseTo(125, 2);
    expect(t.x).toBeCloseTo(0, 2);
    expect(t.y).toBeCloseTo(0, 2);

    const reset = resetAnimation(customClip);
    expect(reset.animation.preset).toBe("none");
    expect(reset.animation.speed).toBe(1);
  });
});

describe("composition evaluation, overlays, audio fades, and validation", () => {
  it("evaluates active scenes, transitions, logos, text, shapes, and audio fades", () => {
    let comp = createTestComposition();
    const img1 = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene 1",
      trackId: "track-images",
      durationMs: 2000,
    });
    comp = img1.composition;
    const img2 = addImageClip(comp, {
      mediaId: "img-2",
      label: "Scene 2",
      trackId: "track-images",
      durationMs: 2000,
    });
    comp = updateClip(img2.composition, img2.clip.id, {
      transition: createTransition("cross-dissolve", 1000),
    });

    const logo = addLogoClip(comp, {
      mediaId: "logo-1",
      label: "Brand",
      trackId: "track-logos",
      durationMs: 4000,
    });
    comp = updateClip(logo.composition, logo.clip.id, {
      applyToAllScenes: false,
      sceneClipIds: [img2.clip.id],
    });

    const text = addTextClip(comp, {
      trackId: "track-text",
      text: "Hello",
      startMs: 500,
      durationMs: 2000,
    });
    comp = text.composition;

    const shape = addShapeClip(comp, {
      trackId: "track-shapes",
      shape: "circle",
      startMs: 0,
      durationMs: 3000,
    });
    comp = shape.composition;

    const audio = addAudioClip(comp, {
      mediaId: "aud-1",
      label: "Music",
      trackId: "track-audio",
      sourceDurationMs: 4000,
      volume: 100,
    });
    comp = updateClip(audio.composition, audio.clip.id, {
      fadeInMs: 1000,
      fadeOutMs: 1000,
    });

    // At 500ms: Scene 1, no logo (only on Scene 2), text active, shape active, audio fade-in 0.5
    const f1 = evaluateComposition(comp, 500);
    expect(f1.image?.mediaId).toBe("img-1");
    expect(f1.logos).toHaveLength(0);
    expect(f1.text).toHaveLength(1);
    expect(f1.shapes).toHaveLength(1);
    expect(f1.audio[0]?.gain).toBeCloseTo(0.5, 2);

    // At 2500ms: Scene 2 mid cross-dissolve, logo visible, audio fade-out check at 3500ms
    const f2 = evaluateComposition(comp, 2500);
    expect(f2.image?.mediaId).toBe("img-2");
    expect(f2.transition?.type).toBe("cross-dissolve");
    expect(f2.transition?.progress).toBeCloseTo(0.5, 2);
    expect(f2.logos).toHaveLength(1);

    const f3 = evaluateComposition(comp, 3500);
    expect(f3.audio[0]?.gain).toBeCloseTo(0.5, 2);
    expect(audioGainAt(f3.audio[0]!.clip, 5000)).toBe(0);
  });

  it("validates media references, backgrounds, export settings, and migrates legacy schema", () => {
    let comp = createTestComposition();
    comp = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene 1",
      trackId: "track-images",
    }).composition;
    comp = {
      ...comp,
      background: { ...comp.background, type: "video", mediaId: "vid-1", fit: "blur" },
      exportSettings: { ...comp.exportSettings, quality: "custom", bitrateKbps: 50 },
    };

    const invalid = validateComposition(comp, [createMediaReference("img-1", "image")]);
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.some((e) => e.code === "missing-background-reference")).toBe(true);
    expect(invalid.errors.some((e) => e.code === "invalid-bitrate")).toBe(true);

    const validComp = {
      ...comp,
      exportSettings: { ...comp.exportSettings, quality: "high" as const, bitrateKbps: null },
    };
    const valid = validateComposition(validComp, [
      createMediaReference("img-1", "image"),
      createMediaReference("vid-1", "video"),
    ]);
    expect(valid.valid).toBe(true);

    // Serialization round-trip
    const json = serializeComposition(validComp);
    const parsed = parseCompositionJson(json, {
      projectId: "prj_test",
      projectName: "Test",
      width: 1920,
      height: 1080,
      frameRate: 30,
      aspectRatio: "16:9",
    });
    expect(parsed.tracks[0]?.clips).toHaveLength(1);

    // Legacy timeline migration
    const migrated = migrateCompositionPayload({
      schemaVersion: 0,
      timeline: { duration: 4000, tracks: validComp.tracks },
    });
    expect(migrated.migratedFrom).toBe(0);
    expect(Array.isArray(migrated.data.tracks)).toBe(true);
  });

  it("lets several shapes be on screen at once and offsets duplicated shapes", () => {
    let comp = createTestComposition();
    comp = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene",
      trackId: "track-images",
      durationMs: 4000,
    }).composition;
    const rect = addShapeClip(comp, {
      trackId: "track-shapes",
      shape: "rectangle",
      startMs: 0,
      durationMs: 4000,
    });
    const circle = addShapeClip(rect.composition, {
      trackId: "track-shapes",
      shape: "circle",
      startMs: 0,
      durationMs: 4000,
    });
    comp = circle.composition;

    // Both start at 0 instead of the circle being pushed after the rectangle.
    expect(circle.clip.startMs).toBe(0);
    expect(evaluateComposition(comp, 1000).shapes).toHaveLength(2);
    expect(
      validateComposition(comp, [createMediaReference("img-1", "image")]).errors.some(
        (error) => error.code === "overlapping-clips",
      ),
    ).toBe(false);

    const moved = moveClip(comp, circle.clip.id, 1000);
    expect(
      moved.tracks.flatMap((t) => t.clips).find((c) => c.id === circle.clip.id)?.startMs,
    ).toBe(1000);

    const duplicated = duplicateClip(comp, rect.clip.id);
    const copy = duplicated.clip as ShapeClip;
    expect(copy.startMs).toBe(0);
    expect(copy.transform.x).toBe(rect.clip.transform.x + 4);
    expect(copy.transform.y).toBe(rect.clip.transform.y + 4);
    expect(evaluateComposition(duplicated.composition, 1000).shapes).toHaveLength(3);
  });

  it("persists no-fill shapes and sanitizes invalid shape colours", () => {
    const fallback = {
      projectId: "prj_test",
      projectName: "Test",
      width: 1920,
      height: 1080,
      frameRate: 30,
      aspectRatio: "16:9" as const,
    };
    const shapesOf = (comp: ReturnType<typeof createTestComposition>) =>
      parseCompositionJson(serializeComposition(comp), fallback)
        .tracks.flatMap((track) => track.clips)
        .filter((clip): clip is ShapeClip => clip.type === "shape");

    const base = createTestComposition();
    const added = addShapeClip(base, { trackId: "track-shapes", shape: "circle" });

    const noFill = updateClip<ShapeClip>(added.composition, added.clip.id, {
      fill: null,
      stroke: "#3B82F6",
      strokeWidth: 4,
    });
    const [roundTripped] = shapesOf(noFill);
    expect(roundTripped?.fill).toBeNull();
    expect(roundTripped?.stroke).toBe("#3b82f6");

    const bad = updateClip<ShapeClip>(added.composition, added.clip.id, {
      fill: "javascript:alert(1)",
      stroke: "not-a-colour",
    });
    const [sanitized] = shapesOf(bad);
    expect(sanitized?.fill).toBe("#ffffff");
    expect(sanitized?.stroke).toBe("#ffffff");
  });
});
