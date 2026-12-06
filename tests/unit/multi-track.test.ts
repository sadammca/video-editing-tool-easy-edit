import { describe, expect, it } from "vitest";

import { MAX_TRACKS_PER_KIND, tracksOfKind } from "@/lib/composition/defaults";
import { imageClips, videoClips } from "@/lib/composition/evaluation";
import { migrateCompositionPayload } from "@/lib/composition/schema";
import {
  addAudioClip,
  addImageClip,
  addTrack,
  addVideoClip,
  removeClip,
  removeTrack,
  reorderTracks,
} from "@/lib/composition/timeline";
import {
  createTransition,
  findPreviousVisualClip,
  listTransitionBoundaries,
  mainLayerZ,
  visualClips,
} from "@/lib/composition/transitions";
import { buildTrackBadgeMap, trackBadge } from "@/lib/timeline/track-badge";
import { COMPOSITION_SCHEMA_VERSION } from "@/types/composition";

import { createTestComposition } from "./helpers/project";

describe("multi-track timeline (v0.2)", () => {
  it("adds and removes extra video/audio tracks up to the cap", () => {
    let comp = createTestComposition();
    expect(comp.schemaVersion).toBe(COMPOSITION_SCHEMA_VERSION);
    expect(tracksOfKind(comp, "video")).toHaveLength(1);

    const second = addTrack(comp, "video");
    expect(second.track).not.toBeNull();
    comp = second.composition;
    expect(tracksOfKind(comp, "video")).toHaveLength(2);
    expect(second.track!.name).toMatch(/Video/);

    const blockedKind = addTrack(comp, "text");
    expect(blockedKind.track).toBeNull();

    for (let i = tracksOfKind(comp, "video").length; i < MAX_TRACKS_PER_KIND; i += 1) {
      const outcome = addTrack(comp, "video");
      expect(outcome.track).not.toBeNull();
      comp = outcome.composition;
    }
    expect(tracksOfKind(comp, "video")).toHaveLength(MAX_TRACKS_PER_KIND);
    expect(addTrack(comp, "video").track).toBeNull();

    // Drain extras until one remains; the final video track cannot be removed.
    while (tracksOfKind(comp, "video").length > 1) {
      const extra = tracksOfKind(comp, "video").find((track) => track.clips.length === 0);
      expect(extra).toBeTruthy();
      comp = removeTrack(comp, extra!.id);
    }
    expect(tracksOfKind(comp, "video")).toHaveLength(1);
    const only = tracksOfKind(comp, "video")[0]!;
    expect(removeTrack(comp, only.id)).toBe(comp);
  });

  it("refuses to remove a non-empty track and reorders by ordered ids", () => {
    let comp = createTestComposition();
    const extra = addTrack(comp, "video");
    comp = extra.composition;
    const trackId = extra.track!.id;
    comp = addVideoClip(comp, {
      mediaId: "vid-1",
      label: "A",
      trackId,
      sourceDurationMs: 3000,
    }).composition;

    expect(removeTrack(comp, trackId).tracks.find((t) => t.id === trackId)).toBeTruthy();

    const ids = [...comp.tracks]
      .sort((a, b) => a.order - b.order)
      .map((track) => track.id);
    const reversed = [...ids].reverse();
    const reordered = reorderTracks(comp, reversed);
    expect(reordered.tracks.find((t) => t.id === reversed[0])!.order).toBe(0);
    expect(reordered.tracks.find((t) => t.id === reversed[reversed.length - 1])!.order).toBe(
      reversed.length - 1,
    );
  });

  it("collects video clips from every video track and stacks by track order", () => {
    let comp = createTestComposition();
    const extra = addTrack(comp, "video");
    comp = extra.composition;
    const primary = tracksOfKind(comp, "video")[0]!;
    const secondary = extra.track!;

    comp = addVideoClip(comp, {
      mediaId: "vid-a",
      label: "Primary",
      trackId: primary.id,
      sourceDurationMs: 2000,
    }).composition;
    comp = addVideoClip(comp, {
      mediaId: "vid-b",
      label: "Overlay",
      trackId: secondary.id,
      sourceDurationMs: 2000,
    }).composition;

    const all = videoClips(comp);
    expect(all).toHaveLength(2);
    expect(imageClips(comp)).toHaveLength(0);

    const lower = all.find((clip) => clip.trackId === primary.id)!;
    const higher = all.find((clip) => clip.trackId === secondary.id)!;
    expect(mainLayerZ(higher, secondary.order)).toBeGreaterThan(
      mainLayerZ(lower, primary.order),
    );
  });

  it("keeps transitions per-track and ripples audio deletes", () => {
    let comp = createTestComposition();
    const extra = addTrack(comp, "video");
    comp = extra.composition;
    const a = tracksOfKind(comp, "video")[0]!;
    const b = extra.track!;

    const first = addVideoClip(comp, {
      mediaId: "v1",
      label: "A1",
      trackId: a.id,
      sourceDurationMs: 2000,
    });
    comp = first.composition;
    const second = addVideoClip(comp, {
      mediaId: "v2",
      label: "A2",
      trackId: a.id,
      sourceDurationMs: 2000,
    });
    comp = second.composition;
    comp = {
      ...comp,
      tracks: comp.tracks.map((track) =>
        track.id !== a.id
          ? track
          : {
              ...track,
              clips: track.clips.map((clip) =>
                clip.id === second.clip.id
                  ? { ...clip, transition: createTransition("cross-dissolve", 400) }
                  : clip,
              ),
            },
      ),
    };

    const other = addVideoClip(comp, {
      mediaId: "v3",
      label: "B1",
      trackId: b.id,
      sourceDurationMs: 2000,
      startMs: 2000,
    });
    comp = other.composition;

    const visuals = visualClips(comp);
    const previous = findPreviousVisualClip(visuals, other.clip);
    expect(previous).toBeNull();

    const boundaries = listTransitionBoundaries(comp);
    expect(boundaries.some((item) => item.toClip.id === second.clip.id)).toBe(true);
    expect(boundaries.every((item) => item.fromClip.trackId === item.toClip.trackId)).toBe(true);

    const audioTrack = tracksOfKind(comp, "audio")[0]!;
    const aud1 = addAudioClip(comp, {
      mediaId: "a1",
      label: "Music",
      trackId: audioTrack.id,
      sourceDurationMs: 4000,
    });
    comp = aud1.composition;
    const aud2 = addAudioClip(comp, {
      mediaId: "a2",
      label: "VO",
      trackId: audioTrack.id,
      sourceDurationMs: 2000,
    });
    comp = aud2.composition;
    expect(aud2.clip.startMs).toBeGreaterThan(0);

    comp = removeClip(comp, aud1.clip.id);
    const remaining = tracksOfKind(comp, "audio")[0]!.clips;
    expect(remaining).toHaveLength(1);
    expect(remaining[0]!.id).toBe(aud2.clip.id);
    expect(remaining[0]!.startMs).toBe(0);
  });

  it("migrates schema v1 payloads to v2", () => {
    const result = migrateCompositionPayload({
      schemaVersion: 1,
      tracks: createTestComposition().tracks,
    });
    expect(result.migratedFrom).toBe(1);
    expect(result.data.schemaVersion).toBe(COMPOSITION_SCHEMA_VERSION);
  });

  it("assigns V/A/I badges by ascending track order within kind", () => {
    let comp = createTestComposition();
    const video1 = tracksOfKind(comp, "video")[0]!;
    const audio1 = tracksOfKind(comp, "audio")[0]!;
    const image1 = tracksOfKind(comp, "image")[0]!;
    expect(trackBadge(comp, video1.id)).toBe("V1");
    expect(trackBadge(comp, audio1.id)).toBe("A1");
    expect(trackBadge(comp, image1.id)).toBe("I1");
    expect(trackBadge(comp, tracksOfKind(comp, "text")[0]!.id)).toBeNull();

    const extra = addTrack(comp, "video");
    comp = extra.composition;
    expect(trackBadge(comp, video1.id)).toBe("V1");
    expect(trackBadge(comp, extra.track!.id)).toBe("V2");

    const badges = buildTrackBadgeMap(comp);
    expect(badges.get(video1.id)).toBe("V1");
    expect(badges.get(extra.track!.id)).toBe("V2");
    expect(badges.get(audio1.id)).toBe("A1");
  });

  it("leaves a gap when ripple delete is off and packs when on", () => {
    let comp = createTestComposition();
    const audioTrack = tracksOfKind(comp, "audio")[0]!;
    const first = addAudioClip(comp, {
      mediaId: "a1",
      label: "Music",
      trackId: audioTrack.id,
      sourceDurationMs: 4000,
    });
    comp = first.composition;
    const second = addAudioClip(comp, {
      mediaId: "a2",
      label: "VO",
      trackId: audioTrack.id,
      sourceDurationMs: 2000,
    });
    comp = second.composition;
    const secondStart = second.clip.startMs;
    expect(secondStart).toBeGreaterThan(0);

    const gapLeft = removeClip(comp, first.clip.id, { ripple: false });
    const remainingGap = tracksOfKind(gapLeft, "audio")[0]!.clips;
    expect(remainingGap).toHaveLength(1);
    expect(remainingGap[0]!.id).toBe(second.clip.id);
    expect(remainingGap[0]!.startMs).toBe(secondStart);

    const packed = removeClip(comp, first.clip.id, { ripple: true });
    const remainingPacked = tracksOfKind(packed, "audio")[0]!.clips;
    expect(remainingPacked).toHaveLength(1);
    expect(remainingPacked[0]!.startMs).toBe(0);

    // Default remains ripple-on for image deletes too.
    const imageTrack = tracksOfKind(comp, "image")[0]!;
    let withImages = addImageClip(comp, {
      mediaId: "img-1",
      label: "A",
      trackId: imageTrack.id,
      durationMs: 2000,
    }).composition;
    withImages = addImageClip(withImages, {
      mediaId: "img-2",
      label: "B",
      trackId: imageTrack.id,
      durationMs: 2000,
    }).composition;
    const imageClipsOnTrack = tracksOfKind(withImages, "image")[0]!.clips;
    expect(imageClipsOnTrack).toHaveLength(2);
    const firstImageId = imageClipsOnTrack[0]!.id;
    const secondImageStart = imageClipsOnTrack[1]!.startMs;
    const afterDefaultDelete = removeClip(withImages, firstImageId);
    const after = tracksOfKind(afterDefaultDelete, "image")[0]!.clips;
    expect(after).toHaveLength(1);
    expect(after[0]!.startMs).toBe(0);
    expect(secondImageStart).toBeGreaterThan(0);
  });
});
