import { createId } from "@/lib/utilities/id";
import {
  COMPOSITION_SCHEMA_VERSION,
  type AnimationSettings,
  type BackgroundSettings,
  type CompositionAspectRatio,
  type CompositionClip,
  type CompositionFrameRate,
  type CompositionResolution,
  type CompositionSettings,
  type CompositionTrack,
  type CompositionTransform,
  type ExportSettings,
  type ClipMotion,
  type ImageClip,
  type ProjectComposition,
  type TransitionSettings,
  type VideoClip,
} from "@/types/composition";

export { MAX_TRACKS_PER_KIND } from "@/types/composition";

import { cloneMotion, createDefaultMotion } from "./motion";

export const DEFAULT_IMAGE_DURATION_MS = 4_000;
export const MIN_CLIP_DURATION_MS = 250;
export const MAX_CLIP_DURATION_MS = 10 * 60 * 1_000;
export const MAX_ANIMATION_DURATION_MS = 30_000;
export const MAX_TRANSITION_DURATION_MS = 5_000;

export const DEFAULT_TRANSFORM: CompositionTransform = {
  x: 0,
  y: 0,
  scale: 100,
  rotation: 0,
  opacity: 100,
  flipX: false,
  flipY: false,
  fit: "cover",
};

/** One-click colours for shape fill and border. User content values, not UI tokens. */
export const SHAPE_COLOR_SWATCHES: readonly { value: string; label: string }[] = [
  { value: "#ffffff", label: "White" },
  { value: "#000000", label: "Black" },
  { value: "#ef4444", label: "Red" },
  { value: "#f97316", label: "Orange" },
  { value: "#facc15", label: "Yellow" },
  { value: "#22c55e", label: "Green" },
  { value: "#06b6d4", label: "Cyan" },
  { value: "#3b82f6", label: "Blue" },
  { value: "#8b5cf6", label: "Purple" },
  { value: "#ec4899", label: "Pink" },
];

export const DEFAULT_ANIMATION: AnimationSettings = {
  preset: "none",
  durationMs: DEFAULT_IMAGE_DURATION_MS,
  speed: 1,
  easing: "ease-in-out",
  custom: {
    startScale: 100,
    endScale: 115,
    startX: 0,
    endX: -4,
    startY: 0,
    endY: -4,
  },
};

export const DEFAULT_TRANSITION: TransitionSettings = {
  type: "none",
  durationMs: 500,
  direction: "right",
  easing: "ease-in-out",
};

export const DEFAULT_BACKGROUND: BackgroundSettings = {
  type: "solid",
  color: "#0b0b0f",
  mediaId: null,
  fit: "cover",
  scale: 100,
  x: 0,
  y: 0,
  opacity: 100,
  blur: 24,
};

const DEFAULT_TRACKS: readonly Omit<CompositionTrack, "clips">[] = [
  { id: "track-images", name: "Images", kind: "image", order: 0, locked: false, visible: true },
  { id: "track-audio", name: "Audio", kind: "audio", order: 1, locked: false, visible: true },
  { id: "track-text", name: "Text", kind: "text", order: 2, locked: false, visible: true },
  { id: "track-shapes", name: "Shapes", kind: "shape", order: 3, locked: false, visible: true },
  { id: "track-logos", name: "Logos", kind: "logo", order: 4, locked: false, visible: true },
  { id: "track-watermarks", name: "Watermarks", kind: "watermark", order: 5, locked: false, visible: true },
  { id: "track-videos", name: "Videos", kind: "video", order: 6, locked: false, visible: true },
];

export function createDefaultTracks(): CompositionTrack[] {
  return DEFAULT_TRACKS.map((track) => ({ ...track, clips: [] }));
}

export function createCompositionSettings(input: {
  width: number;
  height: number;
  frameRate: number;
  aspectRatio: string;
}): CompositionSettings {
  return {
    width: input.width,
    height: input.height,
    frameRate: toFrameRate(input.frameRate),
    aspectRatio: toAspectRatio(input.aspectRatio),
  };
}

export function createDefaultExportSettings(
  settings: CompositionSettings,
): ExportSettings {
  return {
    format: "mp4",
    resolution: toResolution(Math.min(settings.width, settings.height)),
    aspectRatio: settings.aspectRatio,
    frameRate: settings.frameRate,
    quality: "high",
    bitrateKbps: null,
  };
}

export function createDefaultComposition(input: {
  projectId: string;
  projectName: string;
  width: number;
  height: number;
  frameRate: number;
  aspectRatio: string;
}): ProjectComposition {
  const settings = createCompositionSettings(input);
  return {
    schemaVersion: COMPOSITION_SCHEMA_VERSION,
    projectId: input.projectId,
    projectName: input.projectName,
    settings,
    background: { ...DEFAULT_BACKGROUND },
    tracks: createDefaultTracks(),
    exportSettings: createDefaultExportSettings(settings),
  };
}

/** First track of `kind` by ascending `order`, or null if none exist. */
export function findTrackByKind(
  composition: ProjectComposition,
  kind: CompositionTrack["kind"],
): CompositionTrack | null {
  const tracks = tracksOfKind(composition, kind);
  return tracks[0] ?? null;
}

/** All tracks of `kind`, sorted by ascending `order`. */
export function tracksOfKind(
  composition: ProjectComposition,
  kind: CompositionTrack["kind"],
): CompositionTrack[] {
  return composition.tracks
    .filter((track) => track.kind === kind)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export function findTrackById(
  composition: ProjectComposition,
  trackId: string,
): CompositionTrack | null {
  return composition.tracks.find((track) => track.id === trackId) ?? null;
}

/**
 * Resolve the destination track when adding media of `kind`.
 * Prefers `preferredTrackId` when it matches; otherwise the lowest-order track.
 */
export function resolveTargetTrack(
  composition: ProjectComposition,
  kind: CompositionTrack["kind"],
  preferredTrackId: string | null = null,
): CompositionTrack | null {
  if (preferredTrackId) {
    const preferred = findTrackById(composition, preferredTrackId);
    if (preferred && preferred.kind === kind) {
      return preferred;
    }
  }
  return findTrackByKind(composition, kind);
}

/**
 * @deprecated Prefer `findTrackByKind` / `resolveTargetTrack`. Kept for call sites
 * that historically mutated; no longer mutates the composition.
 */
export function findTrack(
  composition: ProjectComposition,
  kind: CompositionTrack["kind"],
): CompositionTrack {
  const existing = findTrackByKind(composition, kind);
  if (existing) {
    return existing;
  }
  return {
    id: createId(`track-${kind}`),
    name: kind.charAt(0).toUpperCase() + kind.slice(1),
    kind,
    order: composition.tracks.length,
    locked: false,
    visible: true,
    clips: [],
  };
}

export function createImageClip(
  mediaId: string,
  label: string,
  startMs: number,
  trackId: string,
  overrides: Partial<Pick<ImageClip, "durationMs" | "layerOrder">> = {},
): ImageClip {
  return {
    id: createId("clip-image"),
    trackId,
    type: "image",
    mediaId,
    label,
    startMs: Math.max(0, Math.round(startMs)),
    durationMs: overrides.durationMs ?? DEFAULT_IMAGE_DURATION_MS,
    layerOrder: overrides.layerOrder ?? 1,
    locked: false,
    transform: { ...DEFAULT_TRANSFORM },
    animation: { ...DEFAULT_ANIMATION, custom: { ...DEFAULT_ANIMATION.custom } },
    motion: createDefaultMotion(),
    transition: { ...DEFAULT_TRANSITION },
  };
}

/** New animation state for a video clip (same shape as an image clip's). */
export function createVideoClipEffects(): Pick<VideoClip, "animation" | "motion" | "transition"> {
  return {
    animation: { ...DEFAULT_ANIMATION, custom: { ...DEFAULT_ANIMATION.custom } },
    motion: createDefaultMotion(),
    transition: { ...DEFAULT_TRANSITION },
  };
}

function freshKeyframeIds(motion: ClipMotion): ClipMotion {
  return {
    ...motion,
    keyframes: motion.keyframes.map((keyframe) => ({ ...keyframe, id: createId("kf") })),
  };
}

export function cloneClip<T extends CompositionClip>(clip: T): T {
  return {
    ...clip,
    id: createId(`clip-${clip.type}`),
    transform: "transform" in clip ? { ...clip.transform } : undefined,
    animation: "animation" in clip ? { ...clip.animation, custom: { ...clip.animation.custom } } : undefined,
    motion: "motion" in clip ? freshKeyframeIds(cloneMotion(clip.motion)) : undefined,
    transition: "transition" in clip ? { ...clip.transition } : undefined,
  } as T;
}

export function endOfClip(clip: CompositionClip): number {
  return clip.startMs + clip.durationMs;
}

export function toFrameRate(value: number): CompositionFrameRate {
  const allowed: CompositionFrameRate[] = [24, 25, 30, 50, 60];
  return allowed.find((frameRate) => frameRate === value) ?? 30;
}

export function toAspectRatio(value: string): CompositionAspectRatio {
  const allowed: CompositionAspectRatio[] = ["16:9", "9:16", "1:1", "4:5", "4:3"];
  return (allowed as string[]).includes(value) ? (value as CompositionAspectRatio) : "16:9";
}

export function toResolution(shortEdge: number): CompositionResolution {
  if (shortEdge >= 2160) return "4k";
  if (shortEdge >= 1440) return "1440p";
  if (shortEdge >= 1080) return "1080p";
  return "720p";
}
