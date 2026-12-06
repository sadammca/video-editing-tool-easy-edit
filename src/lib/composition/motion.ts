import { createId } from "@/lib/utilities/id";
import type {
  AnimationSettings,
  AnimationValues,
  ClipMotion,
  CustomAnimation,
  EasingId,
  EmphasisAnimation,
  EmphasisAnimationId,
  EntranceAnimationId,
  ExitAnimationId,
  Keyframe,
  KeyframeProperty,
  TimedAnimation,
} from "@/types/composition";

import { startEndForAnimation } from "./animation";
import {
  PI,
  T,
  abs,
  add,
  clip,
  cos,
  div,
  easeExpr,
  evalExpr as evalValue,
  fn,
  ifElse,
  lerpExpr,
  lt,
  mod,
  mul,
  num,
  progressExpr,
  sin,
  sub,
  type Expr,
} from "./expr";

// ---------------------------------------------------------------------------------------
// Library
// ---------------------------------------------------------------------------------------

export interface AnimationPresetInfo<Id extends string> {
  id: Id;
  label: string;
  /** Easing selected when the preset is first applied. */
  defaultEasing: EasingId;
  /** Duration in ms selected when the preset is first applied. */
  defaultDurationMs: number;
}

export const ENTRANCE_ANIMATIONS: readonly AnimationPresetInfo<EntranceAnimationId>[] = [
  { id: "fade-in", label: "Fade In", defaultEasing: "ease-out", defaultDurationMs: 800 },
  { id: "zoom-in", label: "Zoom In", defaultEasing: "ease-out", defaultDurationMs: 800 },
  { id: "zoom-out", label: "Zoom Out", defaultEasing: "ease-out", defaultDurationMs: 800 },
  { id: "slide-in-left", label: "Slide In Left", defaultEasing: "ease-out", defaultDurationMs: 700 },
  { id: "slide-in-right", label: "Slide In Right", defaultEasing: "ease-out", defaultDurationMs: 700 },
  { id: "slide-in-top", label: "Slide In Top", defaultEasing: "ease-out", defaultDurationMs: 700 },
  { id: "slide-in-bottom", label: "Slide In Bottom", defaultEasing: "ease-out", defaultDurationMs: 700 },
  { id: "rotate-in", label: "Rotate In", defaultEasing: "ease-out", defaultDurationMs: 900 },
  { id: "bounce-in", label: "Bounce In", defaultEasing: "linear", defaultDurationMs: 1000 },
];

export const EXIT_ANIMATIONS: readonly AnimationPresetInfo<ExitAnimationId>[] = [
  { id: "fade-out", label: "Fade Out", defaultEasing: "ease-in", defaultDurationMs: 800 },
  { id: "zoom-out", label: "Zoom Out", defaultEasing: "ease-in", defaultDurationMs: 800 },
  { id: "slide-out-left", label: "Slide Out Left", defaultEasing: "ease-in", defaultDurationMs: 700 },
  { id: "slide-out-right", label: "Slide Out Right", defaultEasing: "ease-in", defaultDurationMs: 700 },
  { id: "slide-out-top", label: "Slide Out Top", defaultEasing: "ease-in", defaultDurationMs: 700 },
  { id: "slide-out-bottom", label: "Slide Out Bottom", defaultEasing: "ease-in", defaultDurationMs: 700 },
  { id: "rotate-out", label: "Rotate Out", defaultEasing: "ease-in", defaultDurationMs: 900 },
  { id: "bounce-out", label: "Bounce Out", defaultEasing: "linear", defaultDurationMs: 1000 },
];

export const EMPHASIS_ANIMATIONS: readonly AnimationPresetInfo<EmphasisAnimationId>[] = [
  { id: "pulse", label: "Pulse", defaultEasing: "linear", defaultDurationMs: 1200 },
  { id: "shake", label: "Shake", defaultEasing: "linear", defaultDurationMs: 600 },
  { id: "zoom-pulse", label: "Zoom Pulse", defaultEasing: "linear", defaultDurationMs: 1500 },
  { id: "rotate", label: "Rotate", defaultEasing: "linear", defaultDurationMs: 4000 },
  { id: "floating", label: "Floating", defaultEasing: "linear", defaultDurationMs: 3000 },
  { id: "bounce", label: "Bounce", defaultEasing: "linear", defaultDurationMs: 1000 },
];

export const KEYFRAME_PROPERTIES: readonly {
  id: KeyframeProperty;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}[] = [
  { id: "x", label: "Position X", unit: "%", min: -200, max: 200, step: 0.5 },
  { id: "y", label: "Position Y", unit: "%", min: -200, max: 200, step: 0.5 },
  { id: "scaleX", label: "Scale X", unit: "%", min: 1, max: 400, step: 1 },
  { id: "scaleY", label: "Scale Y", unit: "%", min: 1, max: 400, step: 1 },
  { id: "rotation", label: "Rotation", unit: "°", min: -720, max: 720, step: 1 },
  { id: "opacity", label: "Opacity", unit: "%", min: 0, max: 100, step: 1 },
];

export const MAX_KEYFRAMES_PER_PROPERTY = 48;
export const MAX_ANIMATION_MS = 30_000;

// ---------------------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------------------

export const IDENTITY_VALUES: AnimationValues = {
  x: 0,
  y: 0,
  scale: 100,
  rotation: 0,
  opacity: 100,
};

export function createDefaultMotion(): ClipMotion {
  return {
    entrance: { preset: "none", durationMs: 800, delayMs: 0, easing: "ease-out" },
    emphasis: { preset: "none", durationMs: 1200, delayMs: 0, easing: "linear", intensity: 100 },
    exit: { preset: "none", durationMs: 800, delayMs: 0, easing: "ease-in" },
    custom: {
      enabled: false,
      durationMs: 1500,
      delayMs: 0,
      easing: "ease-in-out",
      from: { ...IDENTITY_VALUES },
      to: { ...IDENTITY_VALUES },
    },
    keyframes: [],
  };
}

export function cloneMotion(motion: ClipMotion): ClipMotion {
  return {
    entrance: { ...motion.entrance },
    emphasis: { ...motion.emphasis },
    exit: { ...motion.exit },
    custom: { ...motion.custom, from: { ...motion.custom.from }, to: { ...motion.custom.to } },
    keyframes: motion.keyframes.map((keyframe) => ({ ...keyframe })),
  };
}

export function createKeyframe(
  property: KeyframeProperty,
  timeMs: number,
  value: number,
  easing: EasingId = "ease-in-out",
): Keyframe {
  return { id: createId("kf"), property, timeMs: Math.max(0, Math.round(timeMs)), value, easing };
}

/** True when the clip has any entrance/emphasis/exit/custom animation or keyframes. */
export function hasMotion(motion: ClipMotion): boolean {
  return (
    motion.entrance.preset !== "none" ||
    motion.emphasis.preset !== "none" ||
    motion.exit.preset !== "none" ||
    motion.custom.enabled ||
    motion.keyframes.length > 0
  );
}

export function sortedKeyframes(
  keyframes: readonly Keyframe[],
  property?: KeyframeProperty,
): Keyframe[] {
  return keyframes
    .filter((keyframe) => property === undefined || keyframe.property === property)
    .sort((a, b) => a.timeMs - b.timeMs || a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------------------------------
// Channel contributions
// ---------------------------------------------------------------------------------------

/**
 * What one effect adds to a clip's transform. `x`/`y`/`rotation` are added;
 * `scale`/`opacity` are multiplied. Missing channels leave the value unchanged.
 */
export interface Delta {
  x?: Expr;
  y?: Expr;
  scaleX?: Expr;
  scaleY?: Expr;
  rotation?: Expr;
  opacity?: Expr;
}

const uniform = (scale: Expr): Delta => ({ scaleX: scale, scaleY: scale });

/**
 * Entrance spec: the delta at progress `q` (0 = just starting, 1 = settled). Exits reuse
 * these curves in reverse (`q = 1 - progress`), so each exit mirrors its entrance.
 */
function entranceDelta(id: EntranceAnimationId | ExitAnimationId, q: Expr): Delta {
  switch (id) {
    case "fade-in":
    case "fade-out":
      return { opacity: q };
    case "zoom-in":
      return { ...uniform(lerpExpr(0.6, 1, q)), opacity: q };
    case "zoom-out":
      return { ...uniform(lerpExpr(1.5, 1, q)), opacity: q };
    case "slide-in-left":
    case "slide-out-left":
      return { x: lerpExpr(-100, 0, q) };
    case "slide-in-right":
    case "slide-out-right":
      return { x: lerpExpr(100, 0, q) };
    case "slide-in-top":
    case "slide-out-top":
      return { y: lerpExpr(-100, 0, q) };
    case "slide-in-bottom":
    case "slide-out-bottom":
      return { y: lerpExpr(100, 0, q) };
    case "rotate-in":
    case "rotate-out":
      return {
        rotation: lerpExpr(-90, 0, q),
        ...uniform(lerpExpr(0.6, 1, q)),
        opacity: q,
      };
    case "bounce-in":
    case "bounce-out":
      return {
        ...uniform(lerpExpr(0.3, 1, easeExpr("bounce-out", q))),
        opacity: clip(mul(q, num(4)), 0, 1),
      };
    default:
      return {};
  }
}

/** Zoom Out as an exit shrinks the clip, so it reuses the Zoom In curve in reverse. */
function exitCurve(id: ExitAnimationId): EntranceAnimationId | ExitAnimationId {
  return id === "zoom-out" ? "zoom-in" : id;
}

export function entranceContribution(slot: TimedAnimation<EntranceAnimationId>, tc: Expr): Delta {
  if (slot.preset === "none") return {};
  const p = easeExpr(
    slot.easing,
    progressExpr(slot.delayMs / 1000, Math.max(1, slot.durationMs) / 1000, tc),
  );
  return entranceDelta(slot.preset, p);
}

export function exitContribution(
  slot: TimedAnimation<ExitAnimationId>,
  clipDurationMs: number,
  tc: Expr,
): Delta {
  if (slot.preset === "none") return {};
  const length = Math.max(1, slot.durationMs);
  const start = Math.max(0, clipDurationMs - slot.delayMs - length);
  const p = easeExpr(slot.easing, progressExpr(start / 1000, length / 1000, tc));
  return entranceDelta(exitCurve(slot.preset), sub(num(1), p));
}

export function emphasisContribution(slot: EmphasisAnimation, tc: Expr): Delta {
  if (slot.preset === "none") return {};
  const cycle = Math.max(100, slot.durationMs) / 1000;
  const k = Math.max(0, slot.intensity) / 100;
  const running = fn("max", sub(tc, num(slot.delayMs / 1000)), num(0));
  const phase = div(mod(running, num(cycle)), num(cycle));
  const turn = mul(num(2 * PI), phase);
  // Half-cosine bump: 0 at the loop start, 1 at the middle, 0 again at the end.
  const bump = mul(num(0.5), sub(num(1), cos(turn)));
  switch (slot.preset) {
    case "pulse":
      return {
        ...uniform(add(num(1), mul(num(0.06 * k), sin(turn)))),
        opacity: sub(num(1), mul(num(0.15 * Math.min(1, k)), bump)),
      };
    case "zoom-pulse":
      return uniform(add(num(1), mul(num(0.2 * k), bump)));
    case "shake":
      return {
        x: mul(num(1.5 * k), sin(mul(num(6), turn))),
        rotation: mul(num(1.5 * k), sin(mul(num(6), turn))),
      };
    case "rotate":
      return { rotation: mul(num(360), phase) };
    case "floating":
      return { y: mul(num(-2.5 * k), sin(turn)) };
    case "bounce":
      return { y: mul(num(-8 * k), abs(sin(mul(num(PI), phase)))) };
    default:
      return {};
  }
}

export function customContribution(slot: CustomAnimation, tc: Expr): Delta {
  if (!slot.enabled) return {};
  const p = easeExpr(
    slot.easing,
    progressExpr(slot.delayMs / 1000, Math.max(1, slot.durationMs) / 1000, tc),
  );
  const { from, to } = slot;
  const scale = div(lerpExpr(from.scale, to.scale, p), num(100));
  return {
    x: lerpExpr(from.x, to.x, p),
    y: lerpExpr(from.y, to.y, p),
    ...uniform(scale),
    rotation: lerpExpr(from.rotation, to.rotation, p),
    opacity: div(lerpExpr(from.opacity, to.opacity, p), num(100)),
  };
}

// ---------------------------------------------------------------------------------------
// Camera move (legacy `animation` field: Ken Burns, pans, custom pan & zoom)
// ---------------------------------------------------------------------------------------

/** Camera-move contribution; also evaluates the older fade/slide/scale presets. */
export function cameraContribution(
  animation: AnimationSettings,
  clipDurationMs: number,
  tc: Expr,
): Delta {
  if (animation.preset === "none") return {};
  const configured = animation.durationMs > 0 ? animation.durationMs : clipDurationMs;
  const length = Math.max(1, Math.min(configured, clipDurationMs));
  const speed = Number.isFinite(animation.speed) && animation.speed > 0 ? animation.speed : 1;
  const raw = clip(mul(div(tc, num(length / 1000)), num(speed)), 0, 1);
  const p = easeExpr(animation.easing, raw);
  const inv = sub(num(1), p);
  switch (animation.preset) {
    case "fade-in":
      return { opacity: p };
    case "fade-out":
      return { opacity: inv };
    case "slide-in":
      return { x: mul(num(-30), inv), opacity: p };
    case "slide-out":
      return { x: mul(num(30), p), opacity: inv };
    case "scale-in":
      return { ...uniform(add(num(0.8), mul(num(0.2), p))), opacity: p };
    case "scale-out":
      return { ...uniform(sub(num(1.2), mul(num(0.2), p))), opacity: inv };
    default: {
      const { start, end } = startEndForAnimation(animation);
      return {
        ...uniform(div(lerpExpr(start.scale, end.scale, p), num(100))),
        x: lerpExpr(start.x, end.x, p),
        y: lerpExpr(start.y, end.y, p),
      };
    }
  }
}

// ---------------------------------------------------------------------------------------
// Keyframes
// ---------------------------------------------------------------------------------------

/**
 * Piecewise keyframe curve for one property, or `null` when it has no keyframes.
 * Before the first keyframe the first value holds; after the last, the last value holds.
 */
export function keyframeTrackExpr(
  keyframes: readonly Keyframe[],
  property: KeyframeProperty,
  scaleValues: number,
  t: Expr = T,
): Expr | null {
  const track = sortedKeyframes(keyframes, property).filter(
    (keyframe) => Number.isFinite(keyframe.timeMs) && Number.isFinite(keyframe.value),
  );
  if (track.length === 0) return null;
  const last = track[track.length - 1]!;
  let expr: Expr = num(last.value * scaleValues);
  for (let i = track.length - 2; i >= 0; i -= 1) {
    const a = track[i]!;
    const b = track[i + 1]!;
    if (b.timeMs <= a.timeMs) continue;
    const p = easeExpr(a.easing, progressExpr(a.timeMs / 1000, (b.timeMs - a.timeMs) / 1000, t));
    const segment = lerpExpr(a.value * scaleValues, b.value * scaleValues, p);
    expr = ifElse(lt(t, num(b.timeMs / 1000)), segment, expr);
  }
  return expr;
}

// ---------------------------------------------------------------------------------------
// Splitting
// ---------------------------------------------------------------------------------------

/**
 * Divide a clip's motion at `splitMs` (clip-local). The first half keeps the entrance, the
 * second half keeps the exit, and every keyframed property gets a boundary keyframe on both
 * sides so the value is continuous across the cut.
 */
export function splitMotion(
  motion: ClipMotion,
  splitMs: number,
): { first: ClipMotion; second: ClipMotion } {
  const first = cloneMotion(motion);
  const second = cloneMotion(motion);

  first.exit = { ...first.exit, preset: "none" };
  second.entrance = { ...second.entrance, preset: "none" };
  second.emphasis = { ...second.emphasis, delayMs: Math.max(0, second.emphasis.delayMs - splitMs) };

  const customStarted = motion.custom.delayMs < splitMs;
  second.custom = {
    ...second.custom,
    enabled: motion.custom.enabled && !customStarted,
    delayMs: Math.max(0, motion.custom.delayMs - splitMs),
  };

  const keyframes: Keyframe[] = [];
  const nextKeyframes: Keyframe[] = [];
  for (const property of KEYFRAME_PROPERTIES) {
    const track = sortedKeyframes(motion.keyframes, property.id);
    if (track.length === 0) continue;
    const scale = property.id === "scaleX" || property.id === "scaleY" || property.id === "opacity" ? 0.01 : 1;
    const expr = keyframeTrackExpr(track, property.id, scale, T);
    const atSplit = expr ? evalValue(expr, splitMs / 1000) / scale : track[0]!.value;
    const before = track.filter((keyframe) => keyframe.timeMs < splitMs);
    const after = track.filter((keyframe) => keyframe.timeMs > splitMs);
    const lastBefore = before[before.length - 1];
    keyframes.push(...before);
    if (after.length > 0 || before.length > 0) {
      keyframes.push({
        id: createId("kf"),
        property: property.id,
        timeMs: splitMs,
        value: atSplit,
        easing: lastBefore?.easing ?? "linear",
      });
    }
    nextKeyframes.push({
      id: createId("kf"),
      property: property.id,
      timeMs: 0,
      value: atSplit,
      easing: lastBefore?.easing ?? "linear",
    });
    for (const keyframe of after) {
      nextKeyframes.push({ ...keyframe, id: createId("kf"), timeMs: keyframe.timeMs - splitMs });
    }
  }
  first.keyframes = keyframes;
  second.keyframes = nextKeyframes;
  return { first, second };
}
