import { describe, expect, it } from "vitest";

import { buildRenderPlan } from "@/features/export";
import {
  applyVideoSections,
  keepVideoSection,
  normalizeSourceSections,
  remainingSourceRanges,
  removeVideoSection,
  resetVideoTrim,
  setVideoPlaybackSpeed,
  splitVideoClip,
  trimVideoEnd,
  trimVideoStart,
} from "@/features/trimming";
import { evaluateComposition } from "@/lib/composition/evaluation";
import { parseCompositionJson, serializeComposition } from "@/lib/composition/schema";
import {
  computeVideoTimelineDurationMs,
  formatPreciseTimecode,
  frameDurationMs,
  frameIndexToMs,
  msToFrameIndex,
  parseTimecodeInput,
  snapMsToFrame,
  sourceToTimelineMs,
  stepFrameMs,
  timelineToSourceMs,
} from "@/lib/composition/time";
import {
  addImageClip,
  addVideoClip,
  addWatermarkClip,
  duplicateClip,
  removeClip,
  reorderClip,
  timelineDurationMs,
  updateClip,
} from "@/lib/composition/timeline";
import { validateComposition } from "@/lib/composition/validation";
import type { VideoClip } from "@/types/composition";

import { createMediaReference, createTestComposition } from "./helpers/project";

describe("frame and time calculations", () => {
  it("converts between milliseconds and frames accurately without drift", () => {
    expect(frameDurationMs(25)).toBe(40);
    expect(msToFrameIndex(1000, 30)).toBe(30);
    expect(frameIndexToMs(30, 30)).toBe(1000);
    expect(snapMsToFrame(1002, 25)).toBe(1000);
    expect(stepFrameMs(1000, 1, 25)).toBe(1040);
    expect(stepFrameMs(1000, -1, 25)).toBe(960);

    expect(formatPreciseTimecode(65_432)).toBe("01:05.432");
    expect(parseTimecodeInput("01:05.432")).toBe(65_432);
    expect(parseTimecodeInput("1250ms")).toBe(1250);
    expect(parseTimecodeInput("2.5s")).toBe(2500);
    expect(parseTimecodeInput("invalid")).toBeNull();
  });

  it("maps source time and timeline time accurately across playback speeds", () => {
    const comp = createTestComposition();
    const { clip } = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "Clip",
      trackId: "track-videos",
      sourceDurationMs: 10_000,
    });
    const sped = {
      ...clip,
      startMs: 2000,
      sourceInMs: 1000,
      sourceOutMs: 5000,
      playbackSpeed: 2,
      durationMs: computeVideoTimelineDurationMs(1000, 5000, 2),
    };
    expect(sped.durationMs).toBe(2000);
    expect(timelineToSourceMs(sped, 3000)).toBe(3000);
    expect(sourceToTimelineMs(sped, 3000)).toBe(3000);
  });
});

describe("video trimming, split, section editing, and timeline", () => {
  it("trims start, trims end, resets trim, and changes playback speed", () => {
    let comp = createTestComposition();
    const added = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "Main.mp4",
      trackId: "track-videos",
      sourceDurationMs: 10_000,
    });
    comp = added.composition;
    const clipId = added.clip.id;

    comp = trimVideoStart(comp, clipId, 2000);
    let current = comp.tracks.find((t) => t.kind === "video")!.clips[0] as VideoClip;
    expect(current.sourceInMs).toBe(2000);
    expect(current.durationMs).toBe(8000);

    comp = trimVideoEnd(comp, clipId, 7000);
    current = comp.tracks.find((t) => t.kind === "video")!.clips[0] as VideoClip;
    expect(current.sourceOutMs).toBe(7000);
    expect(current.durationMs).toBe(5000);

    // Anchored start trim shifts startMs
    comp = trimVideoStart(comp, clipId, 3000, { anchorEnd: true });
    current = comp.tracks.find((t) => t.kind === "video")!.clips[0] as VideoClip;
    expect(current.sourceInMs).toBe(3000);
    expect(current.startMs).toBe(1000);
    expect(current.durationMs).toBe(4000);

    // Playback speed 2x halves timeline duration
    comp = setVideoPlaybackSpeed(comp, clipId, 2);
    current = comp.tracks.find((t) => t.kind === "video")!.clips[0] as VideoClip;
    expect(current.durationMs).toBe(2000);

    // Reset trim restores 0..10000ms source range
    comp = resetVideoTrim(comp, clipId);
    current = comp.tracks.find((t) => t.kind === "video")!.clips[0] as VideoClip;
    expect(current.sourceInMs).toBe(0);
    expect(current.sourceOutMs).toBe(10_000);
    expect(current.durationMs).toBe(5000);
  });

  it("splits at playhead, rejects invalid split positions, removes sections, and keeps sections", () => {
    let comp = createTestComposition();
    const added = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "Source.mp4",
      trackId: "track-videos",
      sourceDurationMs: 10_000,
    });
    comp = added.composition;
    const clipId = added.clip.id;

    // Outside clip range rejected
    const badSplit = splitVideoClip(comp, clipId, 100);
    expect(badSplit.secondClipId).toBeNull();
    expect(badSplit.error).toBeTruthy();

    // Valid split at 4000ms preserves original mediaId
    const split = splitVideoClip(comp, clipId, 4000);
    expect(split.secondClipId).not.toBeNull();
    comp = split.composition;
    const splitClips = comp.tracks.find((t) => t.kind === "video")!.clips as VideoClip[];
    expect(splitClips).toHaveLength(2);
    expect(splitClips[0]!.mediaId).toBe("vid-1");
    expect(splitClips[1]!.mediaId).toBe("vid-1");
    expect(splitClips[0]!.sourceOutMs).toBe(4000);
    expect(splitClips[1]!.sourceInMs).toBe(4000);

    // Remove middle section from second clip (4000..10000 -> remove 6000..8000 -> leaves 4000..6000 & 8000..10000 joined)
    const removed = removeVideoSection(comp, splitClips[1]!.id, 6000, 8000);
    expect(removed.error).toBeUndefined();
    comp = removed.composition;
    const afterRemove = comp.tracks.find((t) => t.kind === "video")!.clips as VideoClip[];
    expect(afterRemove).toHaveLength(3);
    expect(afterRemove[1]!.sourceOutMs).toBe(6000);
    expect(afterRemove[2]!.sourceInMs).toBe(8000);
    expect(afterRemove[2]!.startMs).toBe(afterRemove[1]!.startMs + afterRemove[1]!.durationMs);

    // Keep selected section on first clip (1000..3000)
    const kept = keepVideoSection(comp, afterRemove[0]!.id, 1000, 3000);
    expect(kept.error).toBeUndefined();
    const afterKeep = kept.composition.tracks.find((t) => t.kind === "video")!.clips as VideoClip[];
    expect(afterKeep[0]!.sourceInMs).toBe(1000);
    expect(afterKeep[0]!.sourceOutMs).toBe(3000);
    expect(afterKeep[0]!.sourceDurationMs).toBe(10_000);

    // Duplicate, reorder, and delete
    const dup = duplicateClip(kept.composition, afterKeep[0]!.id);
    expect(dup.clip).not.toBeNull();
    const reordered = reorderClip(dup.composition, dup.clip!.id, 0);
    expect(reordered.tracks.find((t) => t.kind === "video")!.clips[0]!.id).toBe(dup.clip!.id);
    const deleted = removeClip(reordered, dup.clip!.id);
    expect(deleted.tracks.find((t) => t.kind === "video")!.clips).toHaveLength(3);
  });

  it("evaluates video preview state, validates trim ranges, compiles FFmpeg render plans, and persists JSON", () => {
    let comp = createTestComposition();
    const vid = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "Clip 1",
      trackId: "track-videos",
      sourceDurationMs: 8000,
      hasAudioStream: true,
    });
    comp = trimVideoStart(vid.composition, vid.clip.id, 1000);
    comp = trimVideoEnd(comp, vid.clip.id, 5000);
    comp = updateClip<VideoClip>(comp, vid.clip.id, { volume: 80, muted: false });

    // Mixed image + watermark timeline
    comp = addImageClip(comp, {
      mediaId: "img-1",
      label: "Overlay Image",
      trackId: "track-images",
      startMs: 4000,
      durationMs: 2000,
    }).composition;
    comp = addWatermarkClip(comp, {
      trackId: "track-watermarks",
      watermarkKind: "text",
      text: "© Phase 07",
      applyToEntireVideo: true,
    }).composition;

    expect(timelineDurationMs(comp)).toBe(6000);

    const frame = evaluateComposition(comp, 1500);
    expect(frame.video?.mediaId).toBe("vid-1");
    expect(frame.video?.sourceTimeMs).toBe(2500);
    expect(frame.video?.audioGain).toBeCloseTo(0.8, 2);

    const media = [
      createMediaReference("vid-1", "video", {
        metadata: {
          width: 1920,
          height: 1080,
          aspectRatio: 16 / 9,
          durationMs: 8000,
          frameRate: 30,
          videoCodec: null,
          audioCodec: null,
          sampleRate: null,
          channels: null,
        },
      }),
      createMediaReference("img-1", "image"),
    ];

    const validation = validateComposition(comp, media);
    expect(validation.valid).toBe(true);

    // Invalid trim range catches out > sourceDurationMs
    const invalidComp = updateClip<VideoClip>(comp, vid.clip.id, { sourceOutMs: 12_000 });
    expect(
      validateComposition(invalidComp, media).errors.some((e) => e.code === "invalid-trim-range"),
    ).toBe(true);

    // FFmpeg render plan includes accurate trim, audio sync, and watermark
    const plan = buildRenderPlan({
      composition: comp,
      mediaItems: media,
      outputPath: "/workspace/Exports/trimmed.mp4",
      workspaceRoot: "/workspace",
    });
    expect(plan.hasAudio).toBe(true);
    expect(plan.filterComplex).toContain("trim=start=1.000:end=5.000");
    expect(plan.filterComplex).toContain("drawtext=text='© Phase 07'");
    // Trimmed video clip must NOT use -stream_loop -1
    expect(plan.inputs.find((i) => i.mediaId === "vid-1")?.loop).toBe(false);

    // Persistence round-trip
    const parsed = parseCompositionJson(serializeComposition(comp), {
      projectId: "prj_test",
      projectName: "Test",
      width: 1920,
      height: 1080,
      frameRate: 30,
      aspectRatio: "16:9",
    });
    const restored = parsed.tracks.find((t) => t.kind === "video")!.clips[0] as VideoClip;
    expect(restored.sourceInMs).toBe(1000);
    expect(restored.sourceOutMs).toBe(5000);
    expect(restored.volume).toBe(80);
  });

  it("keeps or deletes multiple source sections in one apply", () => {
    expect(
      normalizeSourceSections(
        [
          { startMs: 2000, endMs: 4000 },
          { startMs: 3500, endMs: 5000 },
          { startMs: 100, endMs: 150 },
        ],
        0,
        10_000,
        250,
      ),
    ).toEqual([{ startMs: 2000, endMs: 5000 }]);

    expect(remainingSourceRanges(0, 10_000, [{ startMs: 2000, endMs: 4000 }], 250)).toEqual([
      { startMs: 0, endMs: 2000 },
      { startMs: 4000, endMs: 10_000 },
    ]);

    const base = createTestComposition();
    const added = addVideoClip(base, {
      mediaId: "vid-1",
      label: "Clip",
      trackId: "track-videos",
      sourceDurationMs: 10_000,
    });
    const clipId = added.clip.id;

    const kept = applyVideoSections(
      added.composition,
      clipId,
      [{ startMs: 1000, endMs: 3000 }],
      "keep",
    );
    expect(kept.error).toBeUndefined();
    const keepClips = kept.composition.tracks.find((t) => t.kind === "video")!
      .clips as VideoClip[];
    expect(keepClips).toHaveLength(1);
    expect(keepClips[0]!.sourceInMs).toBe(1000);
    expect(keepClips[0]!.sourceOutMs).toBe(3000);

    const multiKeep = applyVideoSections(
      added.composition,
      clipId,
      [
        { startMs: 1000, endMs: 3000 },
        { startMs: 6000, endMs: 8000 },
      ],
      "keep",
    );
    expect(multiKeep.error).toMatch(/single video/i);
    expect(
      multiKeep.composition.tracks.find((t) => t.kind === "video")!.clips,
    ).toHaveLength(1);

    const deletedEnd = applyVideoSections(
      added.composition,
      clipId,
      [{ startMs: 7000, endMs: 10_000 }],
      "delete",
    );
    expect(deletedEnd.error).toBeUndefined();
    const deleteClips = deletedEnd.composition.tracks.find((t) => t.kind === "video")!
      .clips as VideoClip[];
    expect(deleteClips).toHaveLength(1);
    expect(deleteClips[0]!.sourceInMs).toBe(0);
    expect(deleteClips[0]!.sourceOutMs).toBe(7000);

    const deletedMiddle = applyVideoSections(
      added.composition,
      clipId,
      [{ startMs: 2000, endMs: 4000 }],
      "delete",
    );
    expect(deletedMiddle.error).toMatch(/split/i);
    expect(
      deletedMiddle.composition.tracks.find((t) => t.kind === "video")!.clips,
    ).toHaveLength(1);
  });
});
