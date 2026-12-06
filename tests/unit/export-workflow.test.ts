import { describe, expect, it, vi } from "vitest";

import {
  buildExportFilename,
  buildRenderPlan,
  estimateRemainingSeconds,
  resolveExportDimensions,
  runExportPreflight,
  startExportWorkflow,
} from "@/features/export";
import {
  addAudioClip,
  addImageClip,
  addLogoClip,
  addShapeClip,
  addTextClip,
  updateClip,
} from "@/lib/composition/timeline";
import { createTransition } from "@/lib/composition/transitions";
import type { MediaService } from "@/types";
import type { LogoClip, ShapeClip } from "@/types/composition";
import type { ExportProgress, ExportService } from "@/types/export";

import { createMediaReference, createTestComposition } from "./helpers/project";

function buildFullComposition() {
  let comp = createTestComposition();
  const i1 = addImageClip(comp, {
    mediaId: "img-1",
    label: "One",
    trackId: "track-images",
    durationMs: 3000,
  });
  comp = updateClip(i1.composition, i1.clip.id, {
    animation: { ...i1.clip.animation, preset: "ken-burns-in" },
  });
  const i2 = addImageClip(comp, {
    mediaId: "img-2",
    label: "Two",
    trackId: "track-images",
    durationMs: 3000,
  });
  comp = updateClip(i2.composition, i2.clip.id, {
    transition: createTransition("cross-dissolve", 500),
  });
  comp = addLogoClip(comp, {
    mediaId: "logo-1",
    label: "Brand",
    trackId: "track-logos",
    durationMs: 6000,
  }).composition;
  comp = addTextClip(comp, {
    trackId: "track-text",
    text: "Easy Editing",
    startMs: 500,
    durationMs: 2500,
  }).composition;
  comp = addShapeClip(comp, {
    trackId: "track-shapes",
    shape: "rectangle",
    startMs: 0,
    durationMs: 2000,
  }).composition;
  const aud = addAudioClip(comp, {
    mediaId: "aud-1",
    label: "Track",
    trackId: "track-audio",
    sourceDurationMs: 6000,
  });
  comp = updateClip(aud.composition, aud.clip.id, {
    fadeInMs: 500,
    fadeOutMs: 500,
  });
  return comp;
}

describe("export render plan and workflow", () => {
  it("computes even export dimensions for every aspect ratio and resolution", () => {
    expect(resolveExportDimensions("16:9", "1080p")).toEqual({ width: 1920, height: 1080 });
    expect(resolveExportDimensions("9:16", "1080p")).toEqual({ width: 1080, height: 1920 });
    expect(resolveExportDimensions("1:1", "720p")).toEqual({ width: 720, height: 720 });
    expect(resolveExportDimensions("4:5", "1080p")).toEqual({ width: 1080, height: 1350 });
    expect(resolveExportDimensions("4:3", "1440p")).toEqual({ width: 1920, height: 1440 });
  });

  it("positions dragged (custom) logos by their centre and keeps preset logos edge-anchored", () => {
    const media = [
      createMediaReference("img-1", "image"),
      createMediaReference("img-2", "image"),
      createMediaReference("logo-1", "image"),
      createMediaReference("aud-1", "audio"),
    ];
    const base = buildFullComposition();
    const logo = base.tracks
      .flatMap((track) => track.clips)
      .find((clip) => clip.type === "logo")!;
    const planFor = (composition: typeof base) =>
      buildRenderPlan({
        composition,
        mediaItems: media,
        outputPath: "/workspace/Exports/out.mp4",
        workspaceRoot: "/workspace",
      });

    const preset = planFor(base);
    expect(preset.filterComplex).toMatch(/format=rgba,scale=\d+:-1/);
    expect(preset.filterComplex).toMatch(/overlay=\d+:\d+:eof_action=pass:enable=/);
    expect(preset.durationMs).toBe(6000);

    const custom = planFor(
      updateClip(base, logo.id, {
        positionMode: "custom",
        transform: { ...(logo as LogoClip).transform, x: 20, y: -10 },
      }),
    );
    const { width, height } = resolveExportDimensions(
      base.exportSettings.aspectRatio,
      base.exportSettings.resolution,
    );
    expect(custom.filterComplex).toContain(
      `overlay=${Math.round(width * 0.7)}-w/2:${Math.round(height * 0.4)}-h/2:eof_action=pass:enable=`,
    );
  });

  it("exports circles as circles and honours no-fill and border for both shapes", () => {
    const planWith = (shape: ShapeClip["shape"], patch: Partial<ShapeClip>) => {
      const base = createTestComposition();
      const added = addShapeClip(base, { trackId: "track-shapes", shape, durationMs: 2000 });
      const comp = updateClip<ShapeClip>(added.composition, added.clip.id, patch);
      return buildRenderPlan({
        composition: comp,
        mediaItems: [],
        outputPath: "/workspace/Exports/out.mp4",
        workspaceRoot: "/workspace",
      }).filterComplex;
    };

    // Filled circle: real circle source, not a square drawbox.
    const filledCircle = planWith("circle", { fill: "#ff0000", strokeWidth: 0 });
    expect(filledCircle).toContain("geq=r=255:g=0:b=0");
    expect(filledCircle).not.toContain("drawbox=");

    // No-fill circle with border: only the ring is drawn, in the border colour.
    const ringCircle = planWith("circle", { fill: null, stroke: "#00ff00", strokeWidth: 6 });
    expect(ringCircle.match(/geq=/g)).toHaveLength(1);
    expect(ringCircle).toContain("geq=r=0:g=255:b=0");

    // Inner text is centred on the shape after the fill/stroke layers.
    const labeled = planWith("rectangle", {
      fill: "#ffffff",
      text: "Sale",
      textColor: "#111827",
      fontSize: 40,
    });
    expect(labeled).toContain("drawtext=text='Sale'");
    expect(labeled).toContain("fontcolor=#111827@");

    // Extra kinds export through geq plates (not drawbox).
    const triangle = planWith("triangle", { fill: "#ff00ff", strokeWidth: 0 });
    expect(triangle).toContain("geq=");
    expect(triangle).not.toContain("drawbox=");
    const arrow = planWith("arrow", { fill: "#00ffff", strokeWidth: 0 });
    expect(arrow).toContain("geq=");

    // Rectangle: fill + border are separate boxes; no-fill drops the filled box.
    const filledRect = planWith("rectangle", { fill: "#0000ff", stroke: "#ffffff", strokeWidth: 4 });
    expect(filledRect).toContain("color=#0000ff@1.00:t=fill");
    expect(filledRect).toMatch(/color=#ffffff@1\.00:t=\d+:/);
    const outlineRect = planWith("rectangle", { fill: null, stroke: "#ffffff", strokeWidth: 4 });
    expect(outlineRect).not.toContain("t=fill");
    expect(outlineRect).toMatch(/drawbox=.*t=\d+:/);

    // Untrusted colour strings never reach the filter graph.
    const injected = planWith("rectangle", { fill: "red;movie=/etc/passwd" });
    expect(injected).not.toContain("passwd");
  });

  it("compiles deterministic FFmpeg render plans for mp4, mov, and webm without shell injection", () => {
    const media = [
      createMediaReference("img-1", "image"),
      createMediaReference("img-2", "image"),
      createMediaReference("logo-1", "image"),
      createMediaReference("aud-1", "audio"),
    ];

    for (const format of ["mp4", "mov", "webm"] as const) {
      const base = buildFullComposition();
      const comp = {
        ...base,
        exportSettings: {
          ...base.exportSettings,
          format,
          quality: format === "webm" ? ("custom" as const) : ("high" as const),
          bitrateKbps: format === "webm" ? 4500 : null,
        },
      };
      const plan = buildRenderPlan({
        composition: comp,
        mediaItems: media,
        outputPath: `/workspace/Exports/out.${format}`,
        workspaceRoot: "/workspace",
      });

      expect(plan.format).toBe(format);
      expect(plan.videoCodec).toBe(format === "webm" ? "libvpx-vp9" : "libx264");
      expect(plan.audioCodec).toBe(format === "webm" ? "libopus" : "aac");
      expect(plan.hasAudio).toBe(true);
      expect(plan.ffmpegArgs).toContain("-progress");
      expect(plan.ffmpegArgs).toContain("pipe:1");
      expect(plan.ffmpegArgs[plan.ffmpegArgs.length - 1]).toBe(`/workspace/Exports/out.${format}`);
      expect(plan.filterComplex).toContain("overlay=0:0:eof_action=pass");
      expect(plan.filterComplex).toMatch(/scale=[\d.]+\*|\*[\d.]+/);
      expect(plan.filterComplex).toContain("drawtext=");
      expect(plan.filterComplex).toContain(":expansion=none");
      expect(plan.filterComplex).toContain("drawbox=");
      expect(plan.filterComplex).toContain("afade=t=in");
    }

    expect(() =>
      buildRenderPlan({
        composition: buildFullComposition(),
        mediaItems: media,
        outputPath: "bad\0output.mp4",
      }),
    ).toThrow(/Invalid export output path/);
  });

  it("keeps the video stream running for the whole timeline without shortest overlays", () => {
    // Regression (Phase 10 QA): `overlay=shortest=1` cut multi-image video to the
    // first scene. Visual layers composite with eof_action=pass and enable windows.
    // Long audio must not invent a trailing black section after the last scene.
    let comp = createTestComposition();
    comp = addImageClip(comp, { mediaId: "img-1", label: "A", trackId: "track-images", durationMs: 4000 })
      .composition;
    comp = addImageClip(comp, { mediaId: "img-2", label: "B", trackId: "track-images", durationMs: 4000 })
      .composition;
    comp = addAudioClip(comp, {
      mediaId: "aud-1",
      label: "Long audio",
      trackId: "track-audio",
      sourceDurationMs: 40_000,
    }).composition;
    const plan = buildRenderPlan({
      composition: comp,
      mediaItems: [
        createMediaReference("img-1", "image"),
        createMediaReference("img-2", "image"),
        createMediaReference("aud-1", "audio"),
      ],
      outputPath: "out.mp4",
    });
    expect(plan.durationMs).toBe(8000);
    expect(plan.filterComplex).not.toContain("shortest=1");
    expect(plan.filterComplex).toContain("overlay=0:0:eof_action=pass");
    expect(plan.filterComplex).toContain("between(t,0.000,4.000)");
    expect(plan.filterComplex).toContain("between(t,4.000,8.000)");
    expect(plan.filterComplex).toContain("apad=whole_dur=8.000");
  });

  it("detects live missing media during export preflight", async () => {
    const comp = buildFullComposition();
    const media = [
      createMediaReference("img-1", "image"),
      createMediaReference("img-2", "image"),
      createMediaReference("logo-1", "image"),
      createMediaReference("aud-1", "audio"),
    ];

    const mediaService = {
      checkAvailability: vi.fn(async (ref) =>
        ref.id === "img-2" ? "missing" : "available",
      ),
    } as unknown as MediaService;

    const preflight = await runExportPreflight({
      composition: comp,
      mediaItems: media,
      mediaService,
      outputPath: "/workspace/Exports/video.mp4",
    });

    expect(preflight.valid).toBe(false);
    expect(preflight.missingMediaIds).toEqual(["img-2"]);
    expect(preflight.plan).toBeNull();
  });

  it("polls export progress, computes ETA, and handles completion and failure", async () => {
    vi.useFakeTimers();
    const updates: ExportProgress[] = [];
    let tick = 0;
    const exportsMock: ExportService = {
      isAvailable: () => true,
      start: vi.fn(async () => ({ jobId: "job-1" })),
      getProgress: vi.fn(async () => {
        tick += 1;
        if (tick === 1) {
          return { jobId: "job-1", stage: "Rendering", percent: 50 };
        }
        return {
          jobId: "job-1",
          stage: "Completed",
          percent: 100,
          completed: true,
          outputPath: "/workspace/Exports/out.mp4",
        };
      }),
      cancel: vi.fn(async () => undefined),
    };

    const workflow = await startExportWorkflow({
      exports: exportsMock,
      request: { projectId: "prj_test", format: "mp4" },
      onProgress: (p) => updates.push(p),
    });

    await vi.advanceTimersByTimeAsync(400);
    expect(updates[0]?.percent).toBe(50);

    await vi.advanceTimersByTimeAsync(400);
    expect(updates[1]?.completed).toBe(true);

    workflow.stopPolling();
    vi.useRealTimers();

    expect(buildExportFilename("My Summer Trip!", "mp4")).toBe("My-Summer-Trip!.mp4");
    expect(estimateRemainingSeconds(0, 5000, null)).toBeNull();
    expect(estimateRemainingSeconds(0, 5000, 50)).toBe(5);
  });

  it("preserves startMs gaps between image scenes in the render plan (F-5)", () => {
    let comp = createTestComposition();
    const first = addImageClip(comp, {
      mediaId: "img-1",
      label: "One",
      trackId: "track-images",
      startMs: 0,
      durationMs: 2000,
    });
    comp = first.composition;
    const second = addImageClip(comp, {
      mediaId: "img-2",
      label: "Two",
      trackId: "track-images",
      startMs: 5000,
      durationMs: 2000,
    });
    comp = second.composition;

    const plan = buildRenderPlan({
      composition: comp,
      mediaItems: [createMediaReference("img-1", "image"), createMediaReference("img-2", "image")],
      outputPath: "/workspace/Exports/gap.mp4",
      workspaceRoot: "/workspace",
    });

    // Second scene begins at 5s — stream offset must appear (not back-to-back concat at 2s).
    expect(plan.filterComplex).toContain("5.0000/TB");
    expect(plan.durationMs).toBeGreaterThanOrEqual(7000);
  });
});
