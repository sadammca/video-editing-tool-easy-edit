import type {
  CompositionTrack,
  EasingId,
  ImageClip,
  ProjectComposition,
  TransitionDirection,
  TransitionSettings,
  TransitionType,
  VideoClip,
} from "@/types/composition";

import { MAX_TRANSITION_DURATION_MS } from "./defaults";
import {
  T,
  clip,
  easeExpr,
  lerpExpr,
  mul,
  num,
  progressExpr,
  sub,
  type Expr,
} from "./expr";
import type { Delta } from "./motion";

export type VisualClip = ImageClip | VideoClip;

/** Clips whose edges are at most this far apart count as touching. */
export const TRANSITION_ADJACENCY_TOLERANCE_MS = 50;
export const MIN_TRANSITION_MS = 100;
/** Number of discrete blur steps; the preview and the export both quantise to these. */
export const BLUR_LEVELS = 8;

/**
 * Draw order: videos sit above images; higher `trackOrder` paints above lower.
 * Held outgoing clips sit just below their successor (callers subtract 1).
 */
export function visualBaseZ(clip: VisualClip, trackOrder = 0): number {
  const typeBase = clip.type === "video" ? 4 : 0;
  return typeBase + trackOrder * 10;
}

export function mainLayerZ(clip: VisualClip, trackOrder = 0): number {
  return visualBaseZ(clip, trackOrder) + Math.min(0.9, clip.layerOrder / 1000);
}

/** Map clip id → owning track order for z-stacking. */
export function trackOrderByClipId(composition: ProjectComposition): Map<string, number> {
  const map = new Map<string, number>();
  for (const track of composition.tracks) {
    for (const clip of track.clips) {
      map.set(clip.id, track.order);
    }
  }
  return map;
}

/** Blur sigma at the highest level, as a fraction of the canvas width. */
export const BLUR_MAX_SIGMA_FRACTION = 0.02;

// ---------------------------------------------------------------------------------------
// Library
// ---------------------------------------------------------------------------------------

export type TransitionCategoryId = "basic" | "slide" | "zoom" | "creative";

export interface TransitionInfo {
  type: TransitionType;
  label: string;
  category: TransitionCategoryId;
  /** Directions the user can pick; empty when the type has a fixed direction. */
  directions: readonly TransitionDirection[];
  defaultDirection: TransitionDirection;
  defaultDurationMs: number;
}

export const TRANSITION_CATEGORIES: readonly { id: TransitionCategoryId; label: string }[] = [
  { id: "basic", label: "Basic" },
  { id: "slide", label: "Slide" },
  { id: "zoom", label: "Zoom" },
  { id: "creative", label: "Creative" },
];

const WIPE_DIRECTIONS: readonly TransitionDirection[] = ["left", "right", "up", "down"];
const CIRCLE_DIRECTIONS: readonly TransitionDirection[] = ["open", "close"];

function info(
  type: TransitionType,
  label: string,
  category: TransitionCategoryId,
  extra: Partial<Pick<TransitionInfo, "directions" | "defaultDirection" | "defaultDurationMs">> = {},
): TransitionInfo {
  return {
    type,
    label,
    category,
    directions: extra.directions ?? [],
    defaultDirection: extra.defaultDirection ?? "right",
    defaultDurationMs: extra.defaultDurationMs ?? 600,
  };
}

export const TRANSITION_LIBRARY: readonly TransitionInfo[] = [
  info("none", "None", "basic", { defaultDurationMs: 0 }),
  info("cut", "Cut", "basic", { defaultDurationMs: 0 }),
  info("cross-dissolve", "Cross Dissolve", "basic", { defaultDurationMs: 800 }),
  info("fade-black", "Fade to Black", "basic", { defaultDurationMs: 1000 }),
  info("fade-white", "Fade to White", "basic", { defaultDurationMs: 1000 }),
  info("slide-left", "Slide Left", "slide"),
  info("slide-right", "Slide Right", "slide"),
  info("slide-up", "Slide Up", "slide"),
  info("slide-down", "Slide Down", "slide"),
  info("zoom-in", "Zoom In", "zoom", { defaultDurationMs: 800 }),
  info("zoom-out", "Zoom Out", "zoom", { defaultDurationMs: 800 }),
  info("blur", "Blur", "creative", { defaultDurationMs: 800 }),
  info("wipe", "Wipe", "creative", { directions: WIPE_DIRECTIONS, defaultDirection: "right" }),
  info("circle-reveal", "Circle Reveal", "creative", {
    directions: CIRCLE_DIRECTIONS,
    defaultDirection: "open",
    defaultDurationMs: 900,
  }),
];

const LIBRARY_BY_TYPE = new Map(TRANSITION_LIBRARY.map((item) => [item.type, item]));

export function transitionInfo(type: TransitionType): TransitionInfo {
  return LIBRARY_BY_TYPE.get(type) ?? TRANSITION_LIBRARY[0]!;
}

export function transitionLabel(type: TransitionType): string {
  return transitionInfo(type).label;
}

/** Types that do not run any visible transition. */
export function isInstantTransition(type: TransitionType): boolean {
  return type === "none" || type === "cut";
}

/** Direction to store for `type`: keeps `preferred` only if the type offers it. */
export function directionForType(
  type: TransitionType,
  preferred?: TransitionDirection,
): TransitionDirection {
  const item = transitionInfo(type);
  if (preferred && item.directions.includes(preferred)) return preferred;
  return item.defaultDirection;
}

export function createTransition(type: TransitionType, durationMs?: number): TransitionSettings {
  const item = transitionInfo(type);
  return {
    type,
    durationMs: durationMs ?? item.defaultDurationMs,
    direction: item.defaultDirection,
    easing: "ease-in-out",
  };
}

// ---------------------------------------------------------------------------------------
// Adjacency & validation
// ---------------------------------------------------------------------------------------

const clipEnd = (item: VisualClip): number => item.startMs + item.durationMs;

function isTrackVisible(track: CompositionTrack): boolean {
  return track.visible;
}

/** All image and video clips that can take part in transitions, sorted by start. */
export function visualClips(composition: ProjectComposition): VisualClip[] {
  const result: VisualClip[] = [];
  for (const track of composition.tracks) {
    if (!isTrackVisible(track)) continue;
    for (const item of track.clips) {
      if (item.type === "image") result.push(item);
      else if (item.type === "video" && item.visible) result.push(item);
    }
  }
  return result.sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
}

/**
 * The clip that ends where `target` starts (within tolerance), or `null`.
 * Only considers candidates on the same track (per-track transitions).
 */
export function findPreviousVisualClip(
  clips: readonly VisualClip[],
  target: VisualClip,
): VisualClip | null {
  let best: VisualClip | null = null;
  let bestGap = Infinity;
  for (const candidate of clips) {
    if (candidate.id === target.id) continue;
    if (candidate.trackId !== target.trackId) continue;
    if (candidate.startMs >= target.startMs) continue;
    const gap = Math.abs(clipEnd(candidate) - target.startMs);
    if (gap <= TRANSITION_ADJACENCY_TOLERANCE_MS && gap < bestGap) {
      best = candidate;
      bestGap = gap;
    }
  }
  return best;
}

/** Longest transition allowed between `from` and `to`. */
export function maxTransitionDurationMs(from: VisualClip | null, to: VisualClip): number {
  const limit = from ? Math.min(from.durationMs, to.durationMs) : to.durationMs;
  return Math.max(0, Math.min(MAX_TRANSITION_DURATION_MS, limit));
}

export interface TransitionValidation {
  valid: boolean;
  /** Human readable reason when invalid. */
  message: string | null;
  maxDurationMs: number;
}

export function validateTransitionFor(
  settings: Pick<TransitionSettings, "type" | "durationMs">,
  from: VisualClip | null,
  to: VisualClip,
): TransitionValidation {
  const maxDurationMs = maxTransitionDurationMs(from, to);
  if (isInstantTransition(settings.type)) {
    return { valid: true, message: null, maxDurationMs };
  }
  if (!from) {
    return {
      valid: false,
      message: "There is no clip ending where this clip starts, so there is nothing to transition from.",
      maxDurationMs,
    };
  }
  if (!Number.isFinite(settings.durationMs) || settings.durationMs < MIN_TRANSITION_MS) {
    return {
      valid: false,
      message: `Transition duration must be at least ${MIN_TRANSITION_MS} ms.`,
      maxDurationMs,
    };
  }
  if (settings.durationMs > maxDurationMs) {
    return {
      valid: false,
      message: `Transition duration cannot exceed ${maxDurationMs} ms (the shorter clip or the ${MAX_TRANSITION_DURATION_MS} ms limit).`,
      maxDurationMs,
    };
  }
  return { valid: true, message: null, maxDurationMs };
}

export interface ResolvedTransition {
  fromClip: VisualClip;
  toClip: VisualClip;
  type: TransitionType;
  direction: TransitionDirection;
  easing: EasingId;
  /** Effective duration after clamping to what the two clips allow. */
  durationMs: number;
  /** Timeline time the transition begins (the incoming clip start). */
  startMs: number;
  /** Timeline time the outgoing clip's last frame starts being held. */
  holdStartMs: number;
}

export interface TransitionBoundary {
  fromClip: VisualClip;
  toClip: VisualClip;
  transition: TransitionSettings;
  resolved: ResolvedTransition | null;
  maxDurationMs: number;
  /** Time on the timeline of the cut between the two clips. */
  atMs: number;
}

/** Every pair of touching clips on the same track, whether or not a transition is set. */
export function listTransitionBoundaries(composition: ProjectComposition): TransitionBoundary[] {
  const clips = visualClips(composition);
  const byTrack = new Map<string, VisualClip[]>();
  for (const clip of clips) {
    const list = byTrack.get(clip.trackId) ?? [];
    list.push(clip);
    byTrack.set(clip.trackId, list);
  }
  const boundaries: TransitionBoundary[] = [];
  for (const trackClips of byTrack.values()) {
    for (const toClip of trackClips) {
      const fromClip = findPreviousVisualClip(trackClips, toClip);
      if (!fromClip) continue;
      const maxDurationMs = maxTransitionDurationMs(fromClip, toClip);
      boundaries.push({
        fromClip,
        toClip,
        transition: toClip.transition,
        resolved: resolveFor(fromClip, toClip),
        maxDurationMs,
        atMs: toClip.startMs,
      });
    }
  }
  return boundaries;
}

function resolveFor(fromClip: VisualClip, toClip: VisualClip): ResolvedTransition | null {
  const settings = toClip.transition;
  if (isInstantTransition(settings.type)) return null;
  const max = maxTransitionDurationMs(fromClip, toClip);
  const durationMs = Math.min(settings.durationMs, max);
  if (!Number.isFinite(durationMs) || durationMs < MIN_TRANSITION_MS) return null;
  return {
    fromClip,
    toClip,
    type: settings.type,
    direction: settings.direction,
    easing: settings.easing,
    durationMs,
    startMs: toClip.startMs,
    holdStartMs: clipEnd(fromClip),
  };
}

/** Transitions that actually render (valid type, adjacent clips, usable duration). */
export function resolveTransitions(composition: ProjectComposition): ResolvedTransition[] {
  // A clip can only be held once, so when two clips both start where one ends only the
  // first of them renders its transition.
  const held = new Set<string>();
  const result: ResolvedTransition[] = [];
  for (const boundary of listTransitionBoundaries(composition)) {
    const item = boundary.resolved;
    if (!item || held.has(item.fromClip.id)) continue;
    held.add(item.fromClip.id);
    result.push(item);
  }
  return result;
}

/** The resolved transition into `clip`, if any. */
export function resolvedTransitionInto(
  composition: ProjectComposition,
  clipId: string,
): ResolvedTransition | null {
  return resolveTransitions(composition).find((item) => item.toClip.id === clipId) ?? null;
}

// ---------------------------------------------------------------------------------------
// Contribution to the clip channels
// ---------------------------------------------------------------------------------------

export type MaskDirection = "left" | "right" | "up" | "down";

export interface MaskSpec {
  kind: "wipe" | "circle";
  direction: TransitionDirection;
  /** 0 hides everything, 1 reveals everything. */
  progress: Expr;
}

export interface TransitionDelta extends Delta {
  /** Blur amount 0-1 (quantised to `BLUR_LEVELS`). */
  blur?: Expr;
  mask?: MaskSpec;
  /** Solid colour drawn under both clips for the duration of the transition. */
  backdrop?: "black" | "white";
}

type TransitionParams = Pick<ResolvedTransition, "type" | "direction" | "easing" | "durationMs">;

/** Eased 0-1 progress of a transition at `t` seconds after it started. */
export function transitionProgressExpr(params: TransitionParams, t: Expr = T): Expr {
  return easeExpr(params.easing, progressExpr(0, params.durationMs / 1000, t));
}

const uniformScale = (scale: Expr): Delta => ({ scaleX: scale, scaleY: scale });

/**
 * What the transition adds to the incoming (`to`) or outgoing (`from`) clip.
 * The outgoing clip stays fully opaque while the incoming one fades or is revealed
 * on top of it, so two clips never blend against the project background.
 */
export function transitionContribution(
  role: "incoming" | "outgoing",
  params: TransitionParams,
  t: Expr = T,
): TransitionDelta {
  const p = transitionProgressExpr(params, t);
  const incoming = role === "incoming";
  switch (params.type) {
    case "cross-dissolve":
      return incoming ? { opacity: p } : {};
    case "fade-black":
    case "fade-white": {
      const backdrop = params.type === "fade-black" ? "black" : "white";
      const doubled = mul(p, num(2));
      return incoming
        ? { opacity: clip(sub(doubled, num(1)), 0, 1), backdrop }
        : { opacity: sub(num(1), clip(doubled, 0, 1)), backdrop };
    }
    case "slide-left":
      return { x: incoming ? lerpExpr(100, 0, p) : lerpExpr(0, -100, p) };
    case "slide-right":
      return { x: incoming ? lerpExpr(-100, 0, p) : lerpExpr(0, 100, p) };
    case "slide-up":
      return { y: incoming ? lerpExpr(100, 0, p) : lerpExpr(0, -100, p) };
    case "slide-down":
      return { y: incoming ? lerpExpr(-100, 0, p) : lerpExpr(0, 100, p) };
    case "zoom-in":
      return incoming
        ? { ...uniformScale(lerpExpr(0.7, 1, p)), opacity: p }
        : uniformScale(lerpExpr(1, 1.4, p));
    case "zoom-out":
      return incoming
        ? { ...uniformScale(lerpExpr(1.4, 1, p)), opacity: p }
        : uniformScale(lerpExpr(1, 0.7, p));
    case "blur":
      return incoming ? { blur: sub(num(1), p), opacity: p } : { blur: p };
    case "wipe":
      return incoming ? { mask: { kind: "wipe", direction: params.direction, progress: p } } : {};
    case "circle-reveal":
      return incoming ? { mask: { kind: "circle", direction: params.direction, progress: p } } : {};
    default:
      return {};
  }
}
