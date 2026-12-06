import { createId } from "@/lib/utilities/id";
import type {
  AudioClip,
  CompositionClip,
  CompositionTrack,
  ImageClip,
  LogoClip,
  ProjectComposition,
  ShapeClip,
  TextClip,
  VideoClip,
  WatermarkClip,
} from "@/types/composition";
import type { WatermarkKind } from "@/types/watermark";
import { shapeDisplayName } from "./shapes";
import { computeVideoTimelineDurationMs, timelineToSourceMs } from "./time";
import { cloneMotion, splitMotion } from "./motion";
import { findPreviousVisualClip, maxTransitionDurationMs, type VisualClip } from "./transitions";

import {
  DEFAULT_ANIMATION,
  DEFAULT_BACKGROUND,
  DEFAULT_IMAGE_DURATION_MS,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  MAX_CLIP_DURATION_MS,
  MAX_TRACKS_PER_KIND,
  MIN_CLIP_DURATION_MS,
  createImageClip,
  createVideoClipEffects,
  endOfClip,
  tracksOfKind,
} from "./defaults";

/** Kinds that support user-created extra tracks in v0.2. */
export const ADDABLE_TRACK_KINDS: readonly CompositionTrack["kind"][] = ["video", "audio"];

function canAddTrackKind(kind: CompositionTrack["kind"]): boolean {
  return (ADDABLE_TRACK_KINDS as readonly string[]).includes(kind);
}

function nextTrackName(composition: ProjectComposition, kind: CompositionTrack["kind"]): string {
  const count = tracksOfKind(composition, kind).length + 1;
  const label = kind.charAt(0).toUpperCase() + kind.slice(1);
  return count <= 1 ? label : `${label} ${count}`;
}

/** Rewrite `order` to 0..n-1 preserving relative ranking (stable by id on ties). */
export function normalizeTrackOrders(tracks: CompositionTrack[]): CompositionTrack[] {
  const ranked = [...tracks].sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id),
  );
  const orderById = new Map(ranked.map((track, index) => [track.id, index]));
  return tracks.map((track) => ({
    ...track,
    order: orderById.get(track.id) ?? track.order,
  }));
}

/**
 * Add an empty video or audio track. Caps at {@link MAX_TRACKS_PER_KIND}.
 * Returns the unchanged composition when the kind is not addable or the cap is hit.
 */
export function addTrack(
  composition: ProjectComposition,
  kind: CompositionTrack["kind"],
): { composition: ProjectComposition; track: CompositionTrack | null } {
  if (!canAddTrackKind(kind)) {
    return { composition, track: null };
  }
  if (tracksOfKind(composition, kind).length >= MAX_TRACKS_PER_KIND) {
    return { composition, track: null };
  }
  const maxOrder = composition.tracks.reduce((max, track) => Math.max(max, track.order), -1);
  const track: CompositionTrack = {
    id: createId(`track-${kind}`),
    name: nextTrackName(composition, kind),
    kind,
    order: maxOrder + 1,
    locked: false,
    visible: true,
    clips: [],
  };
  return {
    composition: normalizeComposition({
      ...composition,
      tracks: normalizeTrackOrders([...composition.tracks, track]),
    }),
    track,
  };
}

/**
 * Remove an empty addable track. Blocks removing the last track of a required kind
 * or any track that still has clips.
 */
export function removeTrack(
  composition: ProjectComposition,
  trackId: string,
): ProjectComposition {
  const track = composition.tracks.find((item) => item.id === trackId);
  if (!track) {
    return composition;
  }
  if (!canAddTrackKind(track.kind)) {
    return composition;
  }
  if (track.clips.length > 0) {
    return composition;
  }
  if (tracksOfKind(composition, track.kind).length <= 1) {
    return composition;
  }
  return normalizeComposition({
    ...composition,
    tracks: normalizeTrackOrders(composition.tracks.filter((item) => item.id !== trackId)),
  });
}

/** Reorder tracks to match `orderedIds` (must contain every track id exactly once). */
export function reorderTracks(
  composition: ProjectComposition,
  orderedIds: string[],
): ProjectComposition {
  if (orderedIds.length !== composition.tracks.length) {
    return composition;
  }
  const byId = new Map(composition.tracks.map((track) => [track.id, track]));
  if (orderedIds.some((id) => !byId.has(id))) {
    return composition;
  }
  const unique = new Set(orderedIds);
  if (unique.size !== orderedIds.length) {
    return composition;
  }
  const tracks = orderedIds.map((id, index) => ({
    ...byId.get(id)!,
    order: index,
  }));
  return normalizeComposition({ ...composition, tracks });
}

const EPSILON_MS = 1;

export { endOfClip } from "./defaults";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundMs(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

export function boundedDuration(value: number): number {
  return clamp(roundMs(value), MIN_CLIP_DURATION_MS, MAX_CLIP_DURATION_MS);
}

/**
 * Logo and watermark clips are overlays: they must not invent trailing empty
 * (black) timeline after the last image/video content.
 */
export function isOverlayTrack(kind: CompositionTrack["kind"]): boolean {
  return kind === "logo" || kind === "watermark";
}

/** Image/video scenes define the visible program; tails of other tracks must not pad black. */
export function isSceneTrack(kind: CompositionTrack["kind"]): boolean {
  return kind === "image" || kind === "video";
}

export function timelineDurationMs(composition: ProjectComposition): number {
  let scenes = 0;
  let other = 0;
  let overlays = 0;
  for (const track of composition.tracks) {
    for (const clip of track.clips) {
      const end = endOfClip(clip);
      if (isSceneTrack(track.kind)) {
        scenes = Math.max(scenes, end);
      } else if (isOverlayTrack(track.kind)) {
        overlays = Math.max(overlays, end);
      } else {
        other = Math.max(other, end);
      }
    }
  }
  // Prefer scene length so longer audio/text/logo never invent a black last section.
  if (scenes > 0) return scenes;
  if (other > 0) return other;
  return overlays;
}

export function clipsForTrack(
  composition: ProjectComposition,
  trackId: string,
): CompositionClip[] {
  return composition.tracks.find((track) => track.id === trackId)?.clips ?? [];
}

export function findClip(
  composition: ProjectComposition,
  clipId: string,
): { track: CompositionTrack; clip: CompositionClip } | null {
  for (const track of composition.tracks) {
    const clip = track.clips.find((item) => item.id === clipId);
    if (clip) {
      return { track, clip };
    }
  }
  return null;
}

export function sortedClips(track: CompositionTrack): CompositionClip[] {
  return [...track.clips].sort(
    (a, b) => a.startMs - b.startMs || a.layerOrder - b.layerOrder,
  );
}

function packSequentialTrack(track: CompositionTrack): CompositionTrack {
  const sorted = sortedClips(track);
  let cursor = 0;
  const clips = sorted.map((clip, index) => {
    const duration = boundedDuration(clip.durationMs);
    const startMs = cursor;
    cursor += duration;
    return { ...clip, startMs, durationMs: duration, layerOrder: index + 1 };
  });
  return { ...track, clips };
}

/** Normalize clip order and resolve overlaps inside a single track. */
/**
 * Logo, watermark and shape clips are free-floating overlays that may be on
 * screen together, so their tracks are exempt from one-after-another sequencing
 * (which would otherwise append a logo after another and pad the export with black).
 */
export function trackAllowsOverlap(kind: CompositionTrack["kind"]): boolean {
  return kind === "logo" || kind === "watermark" || kind === "shape";
}

function normalizeTrack(track: CompositionTrack): CompositionTrack {
  const sorted = sortedClips(track);
  if (trackAllowsOverlap(track.kind)) {
    const clips = sorted.map((clip) => ({
      ...clip,
      startMs: roundMs(clip.startMs),
      durationMs: boundedDuration(clip.durationMs),
    }));
    return { ...track, clips };
  }
  let nextStart = 0;
  const clips = sorted.map((clip) => {
    const duration = boundedDuration(clip.durationMs);
    const start = Math.max(roundMs(clip.startMs), nextStart);
    nextStart = start + duration;
    return { ...clip, startMs: start, durationMs: duration };
  });
  return { ...track, clips };
}

function normalizeBackground(
  background: ProjectComposition["background"],
): ProjectComposition["background"] {
  const merged = { ...DEFAULT_BACKGROUND, ...background };
  // Solid backgrounds never keep a stale media id. Image/video with a null id is
  // allowed briefly while the user is picking media; preview/export treat that as solid.
  if (merged.type === "solid") {
    return { ...merged, mediaId: null };
  }
  return merged;
}

/**
 * Keep logo/watermark overlays from extending past the last scene (which would
 * look like a trailing black section on the timeline even when duration ignores them).
 */
function clampOverlayClips(
  tracks: CompositionTrack[],
  contentMs: number,
): CompositionTrack[] {
  if (contentMs <= 0) return tracks;
  return tracks.map((track) => {
    if (!isOverlayTrack(track.kind)) return track;
    const clips = track.clips.map((clip) => {
      const maxStart = Math.max(0, contentMs - MIN_CLIP_DURATION_MS);
      const startMs = clamp(roundMs(clip.startMs), 0, maxStart);
      const durationMs = clamp(
        boundedDuration(clip.durationMs),
        MIN_CLIP_DURATION_MS,
        Math.max(MIN_CLIP_DURATION_MS, contentMs - startMs),
      );
      if (startMs === clip.startMs && durationMs === clip.durationMs) return clip;
      return { ...clip, startMs, durationMs };
    });
    return { ...track, clips };
  });
}

/**
 * Return a normalized, immutable composition snapshot. Images form a
 * non-overlapping sequence; overlay and audio tracks also reject overlaps.
 */
export function normalizeComposition(
  composition: ProjectComposition,
): ProjectComposition {
  const normalizedTracks = clampTransitions(
    composition.tracks.map((track) => normalizeTrack(track)),
  );
  const sceneMs = timelineDurationMs({ ...composition, tracks: normalizedTracks });
  const tracks = clampOverlayClips(normalizedTracks, sceneMs);
  return {
    ...composition,
    tracks,
    background: normalizeBackground(composition.background),
  };
}

/**
 * Keep every transition no longer than what the clips on both sides of the cut allow.
 * Adjacency is per-track (v0.2 multi-track): only clips on the same track can transition.
 */
function clampTransitions(tracks: CompositionTrack[]): CompositionTrack[] {
  return tracks.map((track) => {
    if (track.kind !== "image" && track.kind !== "video") return track;
    const visual = track.clips.filter(
      (clip): clip is VisualClip => clip.type === "image" || clip.type === "video",
    );
    let changed = false;
    const clips = track.clips.map((clip) => {
      if (clip.type !== "image" && clip.type !== "video") return clip;
      const previous = findPreviousVisualClip(visual, clip);
      const max = maxTransitionDurationMs(previous, clip);
      const durationMs = clamp(roundMs(clip.transition.durationMs), 0, Math.max(0, max));
      if (durationMs === clip.transition.durationMs) return clip;
      changed = true;
      return { ...clip, transition: { ...clip.transition, durationMs } };
    });
    return changed ? { ...track, clips } : track;
  });
}

function replaceTrack(
  composition: ProjectComposition,
  trackId: string,
  update: (track: CompositionTrack) => CompositionTrack,
): ProjectComposition {
  return {
    ...composition,
    tracks: composition.tracks.map((track) =>
      track.id === trackId ? update(track) : track,
    ),
  };
}

export function updateTrack(
  composition: ProjectComposition,
  trackId: string,
  patch: Partial<Pick<CompositionTrack, "name" | "locked" | "visible" | "order">>,
): ProjectComposition {
  return replaceTrack(composition, trackId, (track) => ({ ...track, ...patch }));
}

export function updateClip<T extends CompositionClip>(
  composition: ProjectComposition,
  clipId: string,
  patch: Partial<T>,
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found) {
    return composition;
  }
  return normalizeComposition(
    replaceTrack(composition, found.track.id, (track) => ({
      ...track,
      clips: track.clips.map((clip) =>
        clip.id === clipId ? ({ ...clip, ...patch } as CompositionClip) : clip,
      ),
    })),
  );
}

export function updateImageClip(
  composition: ProjectComposition,
  clipId: string,
  patch: Partial<ImageClip>,
): ProjectComposition {
  return updateClip<ImageClip>(composition, clipId, patch);
}

/** Sequential tracks pack following clips after a delete (same-track ripple). */
function shouldRipplePackOnDelete(kind: CompositionTrack["kind"]): boolean {
  return !trackAllowsOverlap(kind);
}

export type RemoveClipOptions = {
  /** When true (default), sequential tracks pack following clips. */
  ripple?: boolean;
};

export function removeClip(
  composition: ProjectComposition,
  clipId: string,
  options: RemoveClipOptions = {},
): ProjectComposition {
  const ripple = options.ripple !== false;
  const found = findClip(composition, clipId);
  if (!found) {
    return composition;
  }
  return normalizeComposition(
    replaceTrack(composition, found.track.id, (track) => {
      const remaining = track.clips.filter((clip) => clip.id !== clipId);
      if (ripple && shouldRipplePackOnDelete(track.kind)) {
        return packSequentialTrack({ ...track, clips: remaining });
      }
      return { ...track, clips: remaining };
    }),
  );
}

export function removeClips(
  composition: ProjectComposition,
  clipIds: string[],
  options: RemoveClipOptions = {},
): ProjectComposition {
  const ripple = options.ripple !== false;
  const idSet = new Set(clipIds);
  if (idSet.size === 0) {
    return composition;
  }
  return normalizeComposition({
    ...composition,
    tracks: composition.tracks.map((track) => {
      const remaining = track.clips.filter((clip) => !idSet.has(clip.id));
      if (remaining.length === track.clips.length) {
        return track;
      }
      return ripple && shouldRipplePackOnDelete(track.kind)
        ? packSequentialTrack({ ...track, clips: remaining })
        : { ...track, clips: remaining };
    }),
  });
}

function defaultStartForTrack(track: CompositionTrack): number {
  return track.clips.reduce((end, clip) => Math.max(end, endOfClip(clip)), 0);
}

export function addClipToComposition(
  composition: ProjectComposition,
  clip: CompositionClip,
): ProjectComposition {
  return normalizeComposition(
    replaceTrack(composition, clip.trackId, (track) => ({
      ...track,
      clips: [...track.clips, clip],
    })),
  );
}

export function addVideoClip(
  composition: ProjectComposition,
  input: {
    mediaId: string;
    label: string;
    trackId: string;
    sourceDurationMs?: number | null;
    hasAudioStream?: boolean | null;
    startMs?: number;
  },
): { composition: ProjectComposition; clip: VideoClip } {
  const track = composition.tracks.find((item) => item.id === input.trackId);
  if (!track) {
    throw new Error("Video track not found.");
  }
  const sourceDurationMs =
    typeof input.sourceDurationMs === "number" && input.sourceDurationMs > 0
      ? Math.max(MIN_CLIP_DURATION_MS, Math.round(input.sourceDurationMs))
      : null;
  const sourceOutMs = sourceDurationMs ?? 5_000;
  const durationMs = boundedDuration(
    computeVideoTimelineDurationMs(0, sourceOutMs, 1),
  );
  const clip: VideoClip = {
    id: createId("clip-video"),
    trackId: track.id,
    type: "video",
    mediaId: input.mediaId,
    label: input.label,
    startMs: input.startMs ?? defaultStartForTrack(track),
    durationMs,
    layerOrder: track.clips.length + 1,
    locked: false,
    sourceInMs: 0,
    sourceOutMs,
    sourceDurationMs,
    playbackSpeed: 1,
    volume: 100,
    muted: false,
    audioEnabled: true,
    hasAudioStream: input.hasAudioStream ?? null,
    visible: true,
    transform: { ...DEFAULT_TRANSFORM },
    ...createVideoClipEffects(),
  };
  return { composition: addClipToComposition(composition, clip), clip };
}

export function addImageClip(
  composition: ProjectComposition,
  input: {
    mediaId: string;
    label: string;
    trackId: string;
    startMs?: number;
    durationMs?: number;
  },
): { composition: ProjectComposition; clip: ImageClip } {
  const track = composition.tracks.find((item) => item.id === input.trackId);
  if (!track) {
    throw new Error("Image track not found.");
  }
  const startMs = input.startMs ?? defaultStartForTrack(track);
  const clip = createImageClip(input.mediaId, input.label, startMs, track.id, {
    durationMs: input.durationMs,
    layerOrder: track.clips.length + 1,
  });
  return { composition: addClipToComposition(composition, clip), clip };
}

export function addAudioClip(
  composition: ProjectComposition,
  input: {
    mediaId: string;
    label: string;
    trackId: string;
    sourceDurationMs?: number | null;
    volume?: number;
  },
): { composition: ProjectComposition; clip: AudioClip } {
  const track = composition.tracks.find((item) => item.id === input.trackId);
  if (!track) {
    throw new Error("Audio track not found.");
  }
  // Keep the full source on disk/metadata, but only place as much audio as the
  // current video/image program needs (e.g. 11s video + 66s music → 11s clip).
  const sourceMs = input.sourceDurationMs ?? DEFAULT_IMAGE_DURATION_MS;
  const sceneMs = timelineDurationMs(composition);
  const startMs = defaultStartForTrack(track);
  const remainingMs = sceneMs > 0 ? Math.max(MIN_CLIP_DURATION_MS, sceneMs - startMs) : sourceMs;
  const duration = boundedDuration(sceneMs > 0 ? Math.min(sourceMs, remainingMs) : sourceMs);
  const clip: AudioClip = {
    id: createId("clip-audio"),
    trackId: track.id,
    type: "audio",
    mediaId: input.mediaId,
    label: input.label,
    startMs,
    durationMs: duration,
    layerOrder: track.clips.length + 1,
    locked: false,
    volume: input.volume ?? 100,
    fadeInMs: 0,
    fadeOutMs: 0,
    trimStartMs: 0,
    sourceDurationMs: input.sourceDurationMs ?? null,
  };
  return { composition: addClipToComposition(composition, clip), clip };
}

export function addLogoClip(
  composition: ProjectComposition,
  input: { mediaId: string; label: string; trackId: string; durationMs?: number },
): { composition: ProjectComposition; clip: LogoClip } {
  const track = composition.tracks.find((item) => item.id === input.trackId);
  if (!track) {
    throw new Error("Logo track not found.");
  }
  // Match content length so a logo never pads the timeline with black frames.
  const contentMs = timelineDurationMs(composition);
  const clip: LogoClip = {
    id: createId("clip-logo"),
    trackId: track.id,
    type: "logo",
    mediaId: input.mediaId,
    label: input.label,
    startMs: 0,
    durationMs: boundedDuration(
      input.durationMs ?? (contentMs > 0 ? contentMs : 5_000),
    ),
    layerOrder: track.clips.length + 1,
    locked: false,
    positionMode: "preset",
    alignment: "top-left",
    margin: 4,
    transform: {
      ...DEFAULT_TRANSFORM,
      fit: "contain",
      scale: 18,
    },
    applyToAllScenes: true,
    sceneClipIds: [],
  };
  return { composition: addClipToComposition(composition, clip), clip };
}

export function addTextClip(
  composition: ProjectComposition,
  input: { trackId: string; text?: string; startMs?: number; durationMs?: number },
): { composition: ProjectComposition; clip: TextClip } {
  const track = composition.tracks.find((item) => item.id === input.trackId);
  if (!track) {
    throw new Error("Text track not found.");
  }
  const clip: TextClip = {
    id: createId("clip-text"),
    trackId: track.id,
    type: "text",
    label: input.text ?? "Title",
    text: input.text ?? "Your title",
    startMs: input.startMs ?? defaultStartForTrack(track),
    durationMs: boundedDuration(input.durationMs ?? DEFAULT_IMAGE_DURATION_MS),
    layerOrder: track.clips.length + 1,
    locked: false,
    fontFamily: "Inter",
    fontSize: 64,
    fontWeight: "600",
    color: "#ffffff",
    align: "center",
    transform: {
      ...DEFAULT_TRANSFORM,
      fit: "contain",
      x: 0,
      y: 8,
    },
  };
  return { composition: addClipToComposition(composition, clip), clip };
}

export function addShapeClip(
  composition: ProjectComposition,
  input: {
    trackId: string;
    shape: ShapeClip["shape"];
    label?: string;
    startMs?: number;
    durationMs?: number;
  },
): { composition: ProjectComposition; clip: ShapeClip } {
  const track = composition.tracks.find((item) => item.id === input.trackId);
  if (!track) {
    throw new Error("Shape track not found.");
  }
  const clip: ShapeClip = {
    id: createId("clip-shape"),
    trackId: track.id,
    type: "shape",
    label: input.label ?? shapeDisplayName(input.shape),
    shape: input.shape,
    startMs: input.startMs ?? defaultStartForTrack(track),
    durationMs: boundedDuration(input.durationMs ?? DEFAULT_IMAGE_DURATION_MS),
    layerOrder: track.clips.length + 1,
    locked: false,
    fill: "#ffffff",
    stroke: "#ffffff",
    strokeWidth: 0,
    text: "",
    textColor: "#111827",
    fontFamily: "Inter",
    fontSize: 36,
    fontWeight: "600",
    transform: {
      ...DEFAULT_TRANSFORM,
      fit: "contain",
      scale: 25,
    },
  };
  return { composition: addClipToComposition(composition, clip), clip };
}

export function addWatermarkClip(
  composition: ProjectComposition,
  input: {
    trackId: string;
    watermarkKind: WatermarkKind;
    mediaId?: string | null;
    label?: string;
    text?: string;
    startMs?: number;
    durationMs?: number;
    applyToEntireVideo?: boolean;
  },
): { composition: ProjectComposition; clip: WatermarkClip } {
  const track = composition.tracks.find((item) => item.id === input.trackId);
  if (!track) {
    throw new Error("Watermark track not found.");
  }
  const timelineTotal = timelineDurationMs(composition);
  const defaultDuration = timelineTotal > 0 ? timelineTotal : 5_000;
  const clip: WatermarkClip = {
    id: createId("clip-watermark"),
    trackId: track.id,
    type: "watermark",
    watermarkKind: input.watermarkKind,
    visible: true,
    label:
      input.label ??
      (input.watermarkKind === "text"
        ? "Text Watermark"
        : input.watermarkKind === "logo"
          ? "Logo Watermark"
          : "Image Watermark"),
    mediaId: input.mediaId ?? null,
    text: input.text ?? "© Easy Editing",
    fontFamily: "Inter",
    fontSize: 36,
    fontWeight: "600",
    color: "#ffffff",
    align: "center",
    textBackgroundColor: null,
    textBackgroundOpacity: 60,
    textOutlineColor: "#000000",
    textOutlineWidth: 0,
    alignment: "bottom-right",
    positionMode: "preset",
    marginX: 4,
    marginY: 4,
    widthPercent: input.watermarkKind === "text" ? 28 : 18,
    heightPercent: input.watermarkKind === "text" ? 10 : 12,
    preserveAspectRatio: true,
    blendMode: "normal",
    applyToEntireVideo: input.applyToEntireVideo ?? true,
    startMs: roundMs(input.startMs ?? 0),
    durationMs: boundedDuration(input.durationMs ?? defaultDuration),
    layerOrder: track.clips.length + 1,
    locked: false,
    transform: {
      ...DEFAULT_TRANSFORM,
      fit: "contain",
      scale: 100,
      opacity: 80,
    },
  };
  return { composition: addClipToComposition(composition, clip), clip };
}

export function moveClip(
  composition: ProjectComposition,
  clipId: string,
  nextStartMs: number,
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found) {
    return composition;
  }
  if (trackAllowsOverlap(found.track.kind)) {
    return updateClip(composition, clipId, {
      startMs: clamp(roundMs(nextStartMs), 0, MAX_CLIP_DURATION_MS),
    });
  }
  const siblings = sortedClips(found.track).filter((clip) => clip.id !== clipId);
  const index = sortedClips(found.track).findIndex((clip) => clip.id === clipId);
  const previous = siblings[index - 1];
  const next = siblings[index];
  const min = previous ? endOfClip(previous) : 0;
  const max = next ? Math.max(min, next.startMs - found.clip.durationMs) : MAX_CLIP_DURATION_MS;
  const startMs = clamp(roundMs(nextStartMs), min, max);
  return updateClip(composition, clipId, { startMs });
}

export function resizeClip(
  composition: ProjectComposition,
  clipId: string,
  durationMs: number,
  options: { ripple?: boolean } = {},
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found) {
    return composition;
  }
  const nextDuration = boundedDuration(durationMs);
  if (trackAllowsOverlap(found.track.kind)) {
    return updateClip(composition, clipId, { durationMs: nextDuration });
  }
  const delta = nextDuration - found.clip.durationMs;
  const sorted = sortedClips(found.track);
  const index = sorted.findIndex((clip) => clip.id === clipId);
  const next = sorted[index + 1];

  if (options.ripple === false && next) {
    const maxDuration = next.startMs - found.clip.startMs;
    return updateClip(composition, clipId, {
      durationMs: clamp(nextDuration, MIN_CLIP_DURATION_MS, Math.max(MIN_CLIP_DURATION_MS, maxDuration)),
    });
  }

  const shifted = delta === 0
    ? found.track.clips
    : found.track.clips.map((clip) => {
        if (clip.startMs <= found.clip.startMs) {
          return clip;
        }
        return { ...clip, startMs: Math.max(0, clip.startMs + delta) };
      });

  return normalizeComposition(
    replaceTrack(composition, found.track.id, (track) => ({
      ...track,
      clips: shifted.map((clip) =>
        clip.id === clipId ? { ...clip, durationMs: nextDuration } : clip,
      ),
    })),
  );
}

export function reorderClip(
  composition: ProjectComposition,
  clipId: string,
  targetIndex: number,
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found) {
    return composition;
  }
  const sorted = sortedClips(found.track);
  const currentIndex = sorted.findIndex((clip) => clip.id === clipId);
  if (currentIndex < 0) {
    return composition;
  }
  const target = clamp(Math.round(targetIndex), 0, sorted.length - 1);
  if (target === currentIndex) {
    return composition;
  }
  const reordered = [...sorted];
  const [moved] = reordered.splice(currentIndex, 1);
  if (!moved) {
    return composition;
  }
  reordered.splice(target, 0, moved);
  let cursor =
    found.track.kind === "image" || found.track.kind === "video"
      ? 0
      : (sorted[0]?.startMs ?? 0);
  const clips = reordered.map((clip, index) => {
    const next = { ...clip, startMs: cursor, layerOrder: index + 1 };
    cursor += clip.durationMs;
    return next;
  });
  return normalizeComposition(
    replaceTrack(composition, found.track.id, (track) => ({ ...track, clips })),
  );
}

export function nudgeClipOrder(
  composition: ProjectComposition,
  clipId: string,
  direction: -1 | 1,
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found) {
    return composition;
  }
  const index = sortedClips(found.track).findIndex((clip) => clip.id === clipId);
  return reorderClip(composition, clipId, index + direction);
}

export function duplicateClip(
  composition: ProjectComposition,
  clipId: string,
): { composition: ProjectComposition; clip: CompositionClip | null } {
  const found = findClip(composition, clipId);
  if (!found) {
    return { composition, clip: null };
  }
  const original = found.clip;
  const copy = {
    ...original,
    id: createId(`clip-${original.type}`),
    label: `${original.label} copy`,
    startMs: trackAllowsOverlap(found.track.kind) ? original.startMs : endOfClip(original),
    layerOrder:
      trackAllowsOverlap(found.track.kind)
        ? found.track.clips.reduce((max, c) => Math.max(max, c.layerOrder), 0) + 1
        : original.layerOrder,
    ...(original.type === "image" || original.type === "video"
      ? {
          transform: { ...original.transform },
          animation: { ...original.animation, custom: { ...original.animation.custom } },
          motion: {
            ...cloneMotion(original.motion),
            keyframes: original.motion.keyframes.map((keyframe) => ({
              ...keyframe,
              id: createId("kf"),
            })),
          },
          transition: { ...original.transition },
        }
      : "transform" in original
        ? { transform: { ...original.transform } }
        : {}),
  } as CompositionClip;

  // A duplicated shape appears at the same time as the original, so nudge it
  // so the copy is not hidden underneath.
  if (copy.type === "shape" && original.type === "shape") {
    copy.transform = {
      ...original.transform,
      x: clamp(original.transform.x + 4, -50, 50),
      y: clamp(original.transform.y + 4, -50, 50),
    };
  }

  const shifted =
    trackAllowsOverlap(found.track.kind)
      ? found.track.clips
      : found.track.clips.map((clip) =>
          clip.startMs >= copy.startMs ? { ...clip, startMs: clip.startMs + copy.durationMs } : clip,
        );
  return {
    composition: normalizeComposition(
      replaceTrack(composition, found.track.id, (track) => ({
        ...track,
        clips: [...shifted, copy],
      })),
    ),
    clip: copy,
  };
}

export function splitClip(
  composition: ProjectComposition,
  clipId: string,
  atMs: number,
): { composition: ProjectComposition; secondClipId: string | null } {
  const found = findClip(composition, clipId);
  if (!found) {
    return { composition, secondClipId: null };
  }
  const splitAt = roundMs(atMs);
  const minSplit = found.clip.startMs + MIN_CLIP_DURATION_MS;
  const maxSplit = endOfClip(found.clip) - MIN_CLIP_DURATION_MS;
  if (splitAt < minSplit || splitAt > maxSplit) {
    return { composition, secondClipId: null };
  }
  const firstDuration = splitAt - found.clip.startMs;
  const secondDuration = found.clip.durationMs - firstDuration;
  const splitSourceMs =
    found.clip.type === "video" ? timelineToSourceMs(found.clip, splitAt) : 0;
  const motionSplit =
    found.clip.type === "image" || found.clip.type === "video"
      ? splitMotion(found.clip.motion, firstDuration)
      : null;
  const second = {
    ...found.clip,
    id: createId(`clip-${found.clip.type}`),
    startMs: splitAt,
    durationMs: secondDuration,
    label: `${found.clip.label} B`,
    ...(found.clip.type === "video"
      ? {
          sourceInMs: splitSourceMs,
          sourceOutMs: found.clip.sourceOutMs,
          durationMs: computeVideoTimelineDurationMs(
            splitSourceMs,
            found.clip.sourceOutMs,
            found.clip.playbackSpeed,
          ),
          transform: { ...found.clip.transform },
          animation: { ...found.clip.animation, custom: { ...found.clip.animation.custom } },
          motion: motionSplit?.second,
          transition: { ...found.clip.transition, type: "none" as const },
        }
      : {}),
    ...(found.clip.type === "audio"
      ? {
          trimStartMs: found.clip.trimStartMs + firstDuration,
          fadeInMs: Math.min(found.clip.fadeInMs, secondDuration),
        }
      : {}),
    ...(found.clip.type === "image"
      ? {
          transform: { ...found.clip.transform },
          animation: { ...found.clip.animation, custom: { ...found.clip.animation.custom } },
          motion: motionSplit?.second,
          transition: { ...found.clip.transition, type: "none" as const },
        }
      : "transform" in found.clip && found.clip.type !== "video"
        ? { transform: { ...found.clip.transform } }
        : {}),
  } as CompositionClip;

  const clips = found.track.clips
    .map((clip) =>
      clip.id === clipId
        ? {
            ...clip,
            durationMs:
              clip.type === "video"
                ? computeVideoTimelineDurationMs(
                    clip.sourceInMs,
                    splitSourceMs,
                    clip.playbackSpeed,
                  )
                : firstDuration,
            ...(clip.type === "video" ? { sourceOutMs: splitSourceMs } : {}),
            ...(motionSplit && (clip.type === "image" || clip.type === "video")
              ? { motion: motionSplit.first }
              : {}),
            label: `${clip.label} A`,
          }
        : clip,
    )
    .concat(second);

  return {
    composition: normalizeComposition(
      replaceTrack(composition, found.track.id, (track) => ({ ...track, clips })),
    ),
    secondClipId: second.id,
  };
}

export function validateTransitionDuration<T extends ImageClip | VideoClip>(
  clip: T,
  previous: ImageClip | VideoClip | null,
): T {
  const max = maxTransitionDurationMs(previous, clip);
  return {
    ...clip,
    transition: {
      ...clip.transition,
      durationMs: clamp(roundMs(clip.transition.durationMs), 0, Math.max(0, max)),
    },
  };
}

export function activeClipsAt(
  track: CompositionTrack,
  timeMs: number,
): CompositionClip[] {
  return track.clips.filter(
    (clip) => timeMs >= clip.startMs && timeMs < endOfClip(clip),
  );
}

export function findVideoClipAt(
  composition: ProjectComposition,
  timeMs: number,
): { clip: VideoClip; previous: VideoClip | null } | null {
  // Prefer the highest-order visible video track that has a clip at this time.
  const tracks = [...tracksOfKind(composition, "video")]
    .filter((track) => track.visible)
    .sort((a, b) => b.order - a.order);
  for (const track of tracks) {
    const videos = sortedClips(track).filter(
      (clip): clip is VideoClip => clip.type === "video" && clip.visible,
    );
    const index = videos.findIndex(
      (clip) => timeMs >= clip.startMs && timeMs < endOfClip(clip),
    );
    if (index < 0) continue;
    return {
      clip: videos[index]!,
      previous: index > 0 ? videos[index - 1]! : null,
    };
  }
  return null;
}

export function findImageClipAt(
  composition: ProjectComposition,
  timeMs: number,
): { clip: ImageClip; previous: ImageClip | null } | null {
  const tracks = [...tracksOfKind(composition, "image")]
    .filter((track) => track.visible)
    .sort((a, b) => b.order - a.order);
  for (const track of tracks) {
    const images = sortedClips(track).filter(
      (clip): clip is ImageClip => clip.type === "image",
    );
    const index = images.findIndex(
      (clip) => timeMs >= clip.startMs && timeMs < endOfClip(clip),
    );
    if (index < 0) continue;
    return {
      clip: images[index]!,
      previous: index > 0 ? images[index - 1]! : null,
    };
  }
  return null;
}

export function ensureDefaultTracks(composition: ProjectComposition): ProjectComposition {
  const required: CompositionTrack["kind"][] = [
    "image",
    "audio",
    "text",
    "shape",
    "logo",
    "watermark",
    "video",
  ];
  const existing = new Set(composition.tracks.map((track) => track.kind));
  const missing = required.filter((kind) => !existing.has(kind));
  const withMissing =
    missing.length === 0
      ? composition
      : {
          ...composition,
          tracks: [
            ...composition.tracks,
            ...missing.map((kind, index) => ({
              id: `track-${kind}`,
              name: kind.charAt(0).toUpperCase() + kind.slice(1),
              kind,
              order: composition.tracks.length + index,
              locked: false,
              visible: true,
              clips: [] as CompositionClip[],
            })),
          ],
        };
  return {
    ...withMissing,
    tracks: normalizeTrackOrders(withMissing.tracks),
  };
}

export const timelineDefaults = {
  DEFAULT_IMAGE_DURATION_MS,
  DEFAULT_ANIMATION,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  MIN_CLIP_DURATION_MS,
  MAX_CLIP_DURATION_MS,
  EPSILON_MS,
};
