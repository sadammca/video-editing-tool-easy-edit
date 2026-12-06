import type {
  ClipMotion,
  EasingId,
  ImageClip,
  Keyframe,
  KeyframeProperty,
  ProjectComposition,
  TransitionSettings,
  TransitionType,
  VideoClip,
} from "@/types/composition";

import {
  KEYFRAME_PROPERTIES,
  MAX_KEYFRAMES_PER_PROPERTY,
  createKeyframe,
  sortedKeyframes,
} from "./motion";
import { evalExpr } from "./expr";
import { keyframeTrackExpr } from "./motion";
import { clamp, findClip, roundMs, updateClip } from "./timeline";
import {
  MIN_TRANSITION_MS,
  directionForType,
  findPreviousVisualClip,
  isInstantTransition,
  maxTransitionDurationMs,
  transitionInfo,
  validateTransitionFor,
  visualClips,
  type VisualClip,
} from "./transitions";

/** Smallest gap between two keyframes of the same property. */
export const MIN_KEYFRAME_GAP_MS = 1;

export function findVisualClip(
  composition: ProjectComposition,
  clipId: string | null | undefined,
): ImageClip | VideoClip | null {
  if (!clipId) return null;
  const found = findClip(composition, clipId);
  if (!found) return null;
  return found.clip.type === "image" || found.clip.type === "video" ? found.clip : null;
}

/** Replace a visual clip's motion. Returns the same composition if the clip is not found. */
export function updateClipMotion(
  composition: ProjectComposition,
  clipId: string,
  updater: (motion: ClipMotion) => ClipMotion,
): ProjectComposition {
  const clip = findVisualClip(composition, clipId);
  if (!clip) return composition;
  return updateClip<ImageClip | VideoClip>(composition, clipId, { motion: updater(clip.motion) });
}

// ---------------------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------------------

export interface TransitionEditResult {
  composition: ProjectComposition;
  /** Why the edit was refused or adjusted; `null` when applied exactly as asked. */
  message: string | null;
  applied: boolean;
}

/** The clip that ends where `clipId` starts, if any. */
export function previousVisualClip(
  composition: ProjectComposition,
  clipId: string,
): VisualClip | null {
  const clip = findVisualClip(composition, clipId);
  if (!clip) return null;
  return findPreviousVisualClip(visualClips(composition), clip);
}

/**
 * Pick a transition from the library for the cut into `clipId`. The default duration is
 * shortened to fit the clips; the edit is refused when the clips are too short for any
 * transition or when no clip ends where this one starts.
 */
export function applyTransitionType(
  composition: ProjectComposition,
  clipId: string,
  type: TransitionType,
): TransitionEditResult {
  const clip = findVisualClip(composition, clipId);
  if (!clip) {
    return { composition, applied: false, message: "That clip no longer exists." };
  }
  const info = transitionInfo(type);
  const previous = previousVisualClip(composition, clipId);
  if (isInstantTransition(type)) {
    return {
      composition: updateClip<ImageClip | VideoClip>(composition, clipId, {
        transition: { ...clip.transition, type, direction: directionForType(type, clip.transition.direction) },
      }),
      applied: true,
      message: null,
    };
  }
  if (!previous) {
    return {
      composition,
      applied: false,
      message:
        "Transitions need a clip that ends exactly where this clip starts. Place the clips back to back first.",
    };
  }
  const max = maxTransitionDurationMs(previous, clip);
  if (max < MIN_TRANSITION_MS) {
    return {
      composition,
      applied: false,
      message: `The clips are too short for a transition (needs at least ${MIN_TRANSITION_MS} ms).`,
    };
  }
  const wanted = clip.transition.type === "none" || clip.transition.type === "cut"
    ? info.defaultDurationMs
    : clip.transition.durationMs;
  const durationMs = Math.min(Math.max(MIN_TRANSITION_MS, wanted), max);
  const adjusted = durationMs !== wanted;
  const transition: TransitionSettings = {
    type,
    durationMs,
    direction: directionForType(type, clip.transition.direction),
    easing: clip.transition.easing,
  };
  return {
    composition: updateClip<ImageClip | VideoClip>(composition, clipId, { transition }),
    applied: true,
    message: adjusted ? `Duration set to ${durationMs} ms, the longest these clips allow.` : null,
  };
}

/** Change duration, direction or easing of an existing transition. Never stores invalid values. */
export function updateTransition(
  composition: ProjectComposition,
  clipId: string,
  patch: Partial<Pick<TransitionSettings, "durationMs" | "direction" | "easing">>,
): TransitionEditResult {
  const clip = findVisualClip(composition, clipId);
  if (!clip) {
    return { composition, applied: false, message: "That clip no longer exists." };
  }
  const next: TransitionSettings = { ...clip.transition, ...patch };
  if (patch.durationMs !== undefined) {
    const previous = previousVisualClip(composition, clipId);
    const check = validateTransitionFor(
      { type: next.type, durationMs: Math.round(patch.durationMs) },
      previous,
      clip,
    );
    if (!check.valid) {
      return { composition, applied: false, message: check.message };
    }
    next.durationMs = Math.round(patch.durationMs);
  }
  if (patch.direction) {
    next.direction = directionForType(next.type, patch.direction);
  }
  return {
    composition: updateClip<ImageClip | VideoClip>(composition, clipId, { transition: next }),
    applied: true,
    message: null,
  };
}

export function removeTransition(composition: ProjectComposition, clipId: string): ProjectComposition {
  const clip = findVisualClip(composition, clipId);
  if (!clip || clip.transition.type === "none") return composition;
  return updateClip<ImageClip | VideoClip>(composition, clipId, {
    transition: { ...clip.transition, type: "none" },
  });
}

// ---------------------------------------------------------------------------------------
// Keyframes
// ---------------------------------------------------------------------------------------

export function keyframeMeta(property: KeyframeProperty) {
  return KEYFRAME_PROPERTIES.find((item) => item.id === property)!;
}

/** Static (un-keyframed) value of `property` on the clip, in keyframe units. */
export function staticPropertyValue(clip: ImageClip | VideoClip, property: KeyframeProperty): number {
  const t = clip.transform;
  switch (property) {
    case "x":
      return t.x;
    case "y":
      return t.y;
    case "scaleX":
    case "scaleY":
      return t.scale;
    case "rotation":
      return t.rotation;
    default:
      return t.opacity;
  }
}

/** Value of the property's keyframe track at `timeMs` (or the static value with no keyframes). */
export function keyframedValueAt(
  clip: ImageClip | VideoClip,
  property: KeyframeProperty,
  timeMs: number,
): number {
  const unit = property === "scaleX" || property === "scaleY" || property === "opacity" ? 0.01 : 1;
  const expr = keyframeTrackExpr(clip.motion.keyframes, property, unit);
  if (!expr) return staticPropertyValue(clip, property);
  return evalExpr(expr, timeMs / 1000) / unit;
}

export function clampKeyframeValue(property: KeyframeProperty, value: number): number {
  const meta = keyframeMeta(property);
  return clamp(Number.isFinite(value) ? value : 0, meta.min, meta.max);
}

export interface KeyframeEditResult {
  composition: ProjectComposition;
  keyframeId: string | null;
  message: string | null;
}

/**
 * Add a keyframe at a clip-local time. The value defaults to what the property currently
 * evaluates to there, so adding a keyframe never changes the animation by itself. A keyframe
 * already at that time is updated instead of duplicated.
 */
export function addKeyframeAt(
  composition: ProjectComposition,
  clipId: string,
  property: KeyframeProperty,
  clipTimeMs: number,
  options: { value?: number; easing?: EasingId } = {},
): KeyframeEditResult {
  const clip = findVisualClip(composition, clipId);
  if (!clip) return { composition, keyframeId: null, message: "That clip no longer exists." };
  const timeMs = clamp(roundMs(clipTimeMs), 0, clip.durationMs);
  const value = clampKeyframeValue(property, options.value ?? keyframedValueAt(clip, property, timeMs));
  const track = sortedKeyframes(clip.motion.keyframes, property);
  const existing = track.find((keyframe) => Math.abs(keyframe.timeMs - timeMs) < MIN_KEYFRAME_GAP_MS + 0.5);
  if (existing) {
    const keyframes = clip.motion.keyframes.map((keyframe) =>
      keyframe.id === existing.id
        ? { ...keyframe, value, easing: options.easing ?? keyframe.easing }
        : keyframe,
    );
    return {
      composition: updateClipMotion(composition, clipId, (motion) => ({ ...motion, keyframes })),
      keyframeId: existing.id,
      message: null,
    };
  }
  if (track.length >= MAX_KEYFRAMES_PER_PROPERTY) {
    return {
      composition,
      keyframeId: null,
      message: `A property can have at most ${MAX_KEYFRAMES_PER_PROPERTY} keyframes.`,
    };
  }
  const keyframe = createKeyframe(property, timeMs, value, options.easing ?? "ease-in-out");
  return {
    composition: updateClipMotion(composition, clipId, (motion) => ({
      ...motion,
      keyframes: [...motion.keyframes, keyframe],
    })),
    keyframeId: keyframe.id,
    message: null,
  };
}

/** Move a keyframe in time and/or change its value or easing. */
export function updateKeyframe(
  composition: ProjectComposition,
  clipId: string,
  keyframeId: string,
  patch: Partial<Pick<Keyframe, "timeMs" | "value" | "easing">>,
): KeyframeEditResult {
  const clip = findVisualClip(composition, clipId);
  const target = clip?.motion.keyframes.find((keyframe) => keyframe.id === keyframeId);
  if (!clip || !target) return { composition, keyframeId: null, message: "That keyframe no longer exists." };
  const next: Keyframe = { ...target };
  if (patch.value !== undefined) next.value = clampKeyframeValue(target.property, patch.value);
  if (patch.easing) next.easing = patch.easing;
  if (patch.timeMs !== undefined) {
    const timeMs = clamp(roundMs(patch.timeMs), 0, clip.durationMs);
    const clash = clip.motion.keyframes.find(
      (keyframe) =>
        keyframe.id !== keyframeId &&
        keyframe.property === target.property &&
        Math.abs(keyframe.timeMs - timeMs) < MIN_KEYFRAME_GAP_MS + 0.5,
    );
    if (clash) {
      return { composition, keyframeId, message: "Another keyframe of this property is already at that time." };
    }
    next.timeMs = timeMs;
  }
  return {
    composition: updateClipMotion(composition, clipId, (motion) => ({
      ...motion,
      keyframes: motion.keyframes.map((keyframe) => (keyframe.id === keyframeId ? next : keyframe)),
    })),
    keyframeId,
    message: null,
  };
}

export function deleteKeyframe(
  composition: ProjectComposition,
  clipId: string,
  keyframeId: string,
): ProjectComposition {
  return updateClipMotion(composition, clipId, (motion) => ({
    ...motion,
    keyframes: motion.keyframes.filter((keyframe) => keyframe.id !== keyframeId),
  }));
}

export function findKeyframe(
  composition: ProjectComposition,
  keyframeId: string | null,
): { clip: ImageClip | VideoClip; keyframe: Keyframe } | null {
  if (!keyframeId) return null;
  for (const track of composition.tracks) {
    for (const clip of track.clips) {
      if (clip.type !== "image" && clip.type !== "video") continue;
      const keyframe = clip.motion.keyframes.find((item) => item.id === keyframeId);
      if (keyframe) return { clip, keyframe };
    }
  }
  return null;
}
