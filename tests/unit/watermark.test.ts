import { describe, expect, it, vi } from "vitest";

import { buildRenderPlan, buildVideoWatermarkRenderPlan } from "@/features/export";
import {
  addWatermarkFromPreset,
  applyPresetToWatermarkClip,
  createBatchItemsFromFiles,
  createWatermarkPresetFromClip,
  deleteWatermarkPreset,
  duplicateWatermarkPreset,
  listWatermarkPresets,
  runBatchWatermarkJob,
  saveWatermarkPreset,
} from "@/features/watermark";
import { evaluateComposition } from "@/lib/composition/evaluation";
import { parseCompositionJson, serializeComposition } from "@/lib/composition/schema";
import {
  addAudioClip,
  addImageClip,
  addWatermarkClip,
  duplicateClip,
  moveClip,
  removeClip,
  resizeClip,
  timelineDurationMs,
  updateClip,
} from "@/lib/composition/timeline";
import { validateComposition } from "@/lib/composition/validation";
import { computeWatermarkBox } from "@/lib/composition/watermark";
import type { WatermarkClip } from "@/types/composition";
import type { ExportService } from "@/types/export";

import { MemoryFileService } from "./helpers/memory-file-service";
import { createMediaReference, createTestComposition } from "./helpers/project";

describe("watermark positioning, types, timeline, and evaluation", () => {
  it("computes deterministic coordinates across all 7 alignments and custom X/Y based on output canvas dimensions", () => {
    const baseComp = createTestComposition();
    const { clip } = addWatermarkClip(baseComp, {
      trackId: "track-watermarks",
      watermarkKind: "logo",
      mediaId: "logo-1",
    });

    const alignments = [
      "top-left",
      "top-center",
      "top-right",
      "center",
      "bottom-left",
      "bottom-center",
      "bottom-right",
    ] as const;

    const boxes = alignments.map((alignment) =>
      computeWatermarkBox(
        { ...clip, alignment, positionMode: "preset", marginX: 5, marginY: 5 },
        1920,
        1080,
        2,
      ),
    );

    // Top-left is near top-left; bottom-right is near bottom-right
    expect(boxes[0]!.xPx).toBe(96);
    expect(boxes[0]!.yPx).toBe(54);
    expect(boxes[6]!.xPx + boxes[6]!.widthPx).toBe(1920 - 96);
    expect(boxes[6]!.yPx + boxes[6]!.heightPx).toBe(1080 - 54);
    // Aspect ratio 2:1 preserved
    expect(boxes[0]!.widthPx / boxes[0]!.heightPx).toBeCloseTo(2, 1);

    const custom = computeWatermarkBox(
      {
        ...clip,
        positionMode: "custom",
        transform: { ...clip.transform, x: 10, y: -20 },
      },
      1920,
      1080,
      1,
    );
    expect(custom.xPx + custom.widthPx / 2).toBeCloseTo(1920 * 0.6, 0);
    expect(custom.yPx + custom.heightPx / 2).toBeCloseTo(1080 * 0.3, 0);
  });

  it("supports simultaneous multiple watermark layers, move, resize, duplicate, remove, and timing", () => {
    let comp = createTestComposition();
    comp = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene 1",
      trackId: "track-images",
      durationMs: 6000,
    }).composition;

    const wm1 = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "logo",
      mediaId: "logo-1",
      startMs: 0,
      durationMs: 6000,
      applyToEntireVideo: true,
    });
    comp = wm1.composition;

    const wm2 = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "text",
      text: "© 2026 Studio",
      startMs: 1000,
      durationMs: 3000,
      applyToEntireVideo: false,
    });
    comp = wm2.composition;

    // Both watermarks coexist at t=2000ms without forcing sequential non-overlap
    const at2s = evaluateComposition(comp, 2000, [
      createMediaReference("img-1", "image"),
      createMediaReference("logo-1", "image"),
    ]);
    expect(at2s.watermarks).toHaveLength(2);

    // At t=500ms only applyToEntireVideo watermark is visible
    const at500ms = evaluateComposition(comp, 500);
    expect(at500ms.watermarks).toHaveLength(1);
    expect(at500ms.watermarks[0]!.clip.id).toBe(wm1.clip.id);

    // Move, resize, duplicate, remove
    comp = moveClip(comp, wm2.clip.id, 1500);
    comp = resizeClip(comp, wm2.clip.id, 2500);
    const moved = comp.tracks.find((t) => t.kind === "watermark")!.clips.find((c) => c.id === wm2.clip.id);
    expect(moved?.startMs).toBe(1500);
    expect(moved?.durationMs).toBe(2500);

    const dup = duplicateClip(comp, wm2.clip.id);
    expect(dup.clip).not.toBeNull();
    comp = removeClip(dup.composition, dup.clip!.id);
    expect(comp.tracks.find((t) => t.kind === "watermark")!.clips).toHaveLength(2);
    expect(timelineDurationMs(comp)).toBe(6000);
  });

  it("validates watermark media, format, opacity, dimensions, text, and persists across JSON round-trip", () => {
    let comp = createTestComposition();
    comp = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene 1",
      trackId: "track-images",
    }).composition;
    const wmImg = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "image",
      mediaId: "wm-gif",
    });
    comp = wmImg.composition;
    const wmTxt = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "text",
      text: "   ",
    });
    comp = updateClip<WatermarkClip>(wmTxt.composition, wmTxt.clip.id, {
      fontFamily: "ComicPapyrusUnknown",
      transform: { ...wmTxt.clip.transform, opacity: 150 },
    });

    const gifRef = createMediaReference("wm-gif", "image", {
      extension: "gif",
      mimeType: "image/gif",
      name: "bad.gif",
    });
    const result = validateComposition(comp, [
      createMediaReference("img-1", "image"),
      gifRef,
    ]);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.code === "unsupported-watermark-format")).toBe(true);
    expect(result.errors.some((e) => e.code === "empty-watermark-text")).toBe(true);
    expect(result.errors.some((e) => e.code === "invalid-opacity")).toBe(true);
    expect(result.warnings.some((w) => w.code === "unsupported-watermark-font")).toBe(true);

    // Fix issues and verify JSON round-trip
    let validComp = updateClip<WatermarkClip>(comp, wmTxt.clip.id, {
      text: "Valid Watermark",
      fontFamily: "Inter",
      transform: { ...wmTxt.clip.transform, opacity: 75, rotation: 15 },
    });
    validComp = updateClip<WatermarkClip>(validComp, wmImg.clip.id, {
      mediaId: "logo-png",
    });
    const json = serializeComposition(validComp);
    const parsed = parseCompositionJson(json, {
      projectId: "prj_test",
      projectName: "Test",
      width: 1920,
      height: 1080,
      frameRate: 30,
      aspectRatio: "16:9",
    });
    const wmTrack = parsed.tracks.find((t) => t.kind === "watermark");
    expect(wmTrack?.clips).toHaveLength(2);
    expect((wmTrack?.clips[1] as WatermarkClip).transform.rotation).toBe(15);
  });

  it("compiles watermark FFmpeg filters with transparency, rotation, opacity, timing, and audio sync", () => {
    let comp = createTestComposition();
    comp = addImageClip(comp, {
      mediaId: "img-1",
      label: "Scene 1",
      trackId: "track-images",
      durationMs: 5000,
    }).composition;
    comp = addAudioClip(comp, {
      mediaId: "aud-1",
      label: "Music",
      trackId: "track-audio",
      sourceDurationMs: 5000,
    }).composition;

    const logo = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "logo",
      mediaId: "logo-png",
      applyToEntireVideo: true,
    });
    comp = updateClip<WatermarkClip>(logo.composition, logo.clip.id, {
      transform: { ...logo.clip.transform, opacity: 70, rotation: 25, scale: 120 },
    });

    const text = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "text",
      text: "© Video Studio",
      startMs: 1000,
      durationMs: 2000,
      applyToEntireVideo: false,
    });
    comp = updateClip<WatermarkClip>(text.composition, text.clip.id, {
      textBackgroundColor: "#000000",
      textOutlineWidth: 2,
    });

    const media = [
      createMediaReference("img-1", "image"),
      createMediaReference("aud-1", "audio"),
      createMediaReference("logo-png", "image", {
        extension: "png",
        mimeType: "image/png",
        name: "logo.png",
      }),
    ];

    const plan = buildRenderPlan({
      composition: comp,
      mediaItems: media,
      outputPath: "/workspace/Exports/watermarked.mp4",
      workspaceRoot: "/workspace",
    });

    expect(plan.hasAudio).toBe(true);
    expect(plan.filterComplex).toContain("format=rgba");
    expect(plan.filterComplex).toContain("rotate=");
    expect(plan.filterComplex).toContain("colorchannelmixer=aa=0.700");
    expect(plan.filterComplex).toContain("overlay=");
    expect(plan.filterComplex).toContain("drawbox=");
    expect(plan.filterComplex).toContain("drawtext=text='© Video Studio'");
    expect(plan.filterComplex).toContain("between(t,1.000,3.000)");
  });
});

describe("watermark presets and batch processing", () => {
  it("creates, persists, updates, duplicates, applies, and deletes local watermark presets without binary data", async () => {
    const files = new MemoryFileService();
    const root = "browser://test/VideoStudio";

    let comp = createTestComposition();
    const added = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "logo",
      mediaId: "logo-1",
      label: "Corner Brand",
    });
    comp = added.composition;

    const preset = createWatermarkPresetFromClip(added.clip, "Brand Corner");
    await saveWatermarkPreset(files, root, preset);

    const loaded = await listWatermarkPresets(files, root);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]!.mediaId).toBe("logo-1");

    // Update
    await saveWatermarkPreset(files, root, {
      ...preset,
      name: "Brand Corner Updated",
      transform: { ...preset.transform, opacity: 55 },
    });
    const updated = await listWatermarkPresets(files, root);
    expect(updated[0]!.name).toBe("Brand Corner Updated");

    // Duplicate
    const dupResult = await duplicateWatermarkPreset(files, root, preset.id);
    expect(dupResult.presets).toHaveLength(2);
    expect(dupResult.duplicated?.name).toBe("Brand Corner Updated copy");

    // Apply to new clip & existing clip
    const fromPreset = addWatermarkFromPreset(comp, updated[0]!, "track-watermarks");
    expect(fromPreset.clip.transform.opacity).toBe(55);
    const updatedExisting = applyPresetToWatermarkClip(
      comp,
      added.clip.id,
      updated[0]!,
    );
    const found = updatedExisting.tracks
      .find((t) => t.kind === "watermark")!
      .clips.find((c) => c.id === added.clip.id) as WatermarkClip;
    expect(found.transform.opacity).toBe(55);

    // Delete
    const afterDelete = await deleteWatermarkPreset(files, root, preset.id);
    expect(afterDelete).toHaveLength(1);
  });

  it("runs batch watermark jobs with progress, failure handling, and cancellation", async () => {
    const baseComp = createTestComposition();
    const { clip } = addWatermarkClip(baseComp, {
      trackId: "track-watermarks",
      watermarkKind: "text",
      text: "© Batch",
    });
    const preset = createWatermarkPresetFromClip(clip, "Batch Text");

    // Standalone video render plan generation
    const videoPlan = buildVideoWatermarkRenderPlan({
      sourceVideoPath: "/videos/input.mp4",
      outputPath: "/workspace/Exports/Batch/input-watermarked.mp4",
      width: 1920,
      height: 1080,
      frameRate: 30,
      durationMs: 5000,
      preset,
      format: "mp4",
    });
    expect(videoPlan.ffmpegArgs).toContain("copy");

    const file1 = new File([new Uint8Array([1, 2, 3])], "clip-a.mp4", { type: "video/mp4" });
    const file2 = new File([new Uint8Array([4, 5, 6])], "clip-b.mp4", { type: "video/mp4" });
    const badFile = new File([new Uint8Array([1])], "notes.txt", { type: "text/plain" });
    const batchItems = createBatchItemsFromFiles([file1, file2, badFile]);
    expect(batchItems[2]!.status).toBe("failed");

    let call = 0;
    const controller = new AbortController();
    const updates: string[] = [];
    const exportsMock: ExportService = {
      isAvailable: () => true,
      start: vi.fn(async () => {
        call += 1;
        return { jobId: `batch-${call}` };
      }),
      getProgress: vi.fn(async (jobId) => {
        if (jobId === "batch-1") {
          return {
            jobId,
            stage: "Completed",
            percent: 100,
            completed: true,
            outputPath: "/out/clip-a-watermarked.mp4",
          };
        }
        // Cancel during second file
        controller.abort();
        return { jobId, stage: "Rendering", percent: 25 };
      }),
      cancel: vi.fn(async () => undefined),
    };

    const summary = await runBatchWatermarkJob({
      items: batchItems,
      config: { preset, outputDirectory: "/out", format: "mp4" },
      exports: exportsMock,
      signal: controller.signal,
      onItemUpdate: (item) => updates.push(`${item.name}:${item.status}`),
    });

    expect(summary.completed).toBe(1);
    expect(summary.cancelled).toBe(1);
    expect(summary.failed).toBe(1);
    expect(updates.some((u) => u === "clip-a.mp4:completed")).toBe(true);
    expect(updates.some((u) => u === "clip-b.mp4:cancelled")).toBe(true);
  });
});
