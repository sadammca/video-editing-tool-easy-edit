import type { ImageClip, VideoClip } from "@/types/composition";

import {
  T,
  add,
  clip,
  isConstant,
  min,
  mul,
  num,
  type Expr,
} from "./expr";
import {
  cameraContribution,
  customContribution,
  emphasisContribution,
  entranceContribution,
  exitContribution,
  keyframeTrackExpr,
  type Delta,
} from "./motion";
import {
  transitionContribution,
  type MaskSpec,
  type ResolvedTransition,
  type TransitionDelta,
} from "./transitions";

/**
 * Every animated property of one visual clip as an expression of time.
 * The preview evaluates these with `evalExpr`; the export prints them with `toFfmpeg`.
 * Units: x/y percent of the canvas, scale multipliers, rotation degrees, opacity 0-1,
 * blur 0-1.
 */
export interface ClipChannels {
  x: Expr;
  y: Expr;
  scaleX: Expr;
  scaleY: Expr;
  rotation: Expr;
  opacity: Expr;
  blur: Expr;
  mask: MaskSpec | null;
  backdrop: "black" | "white" | null;
}

export interface ChannelOptions {
  /**
   * `main`: the clip is playing; animations run on clip-local time `T`.
   * `outgoing`: the clip is frozen on its last frame; animations are held at their end
   * state while `T` is the time since the transition started.
   */
  role: "main" | "outgoing";
  /** Transition running into this clip (`main` role). */
  incoming?: Pick<ResolvedTransition, "type" | "direction" | "easing" | "durationMs"> | null;
  /** Transition this clip is leaving through (`outgoing` role). */
  leaving?: Pick<ResolvedTransition, "type" | "direction" | "easing" | "durationMs"> | null;
}

function sum(base: Expr, deltas: readonly (Expr | undefined)[]): Expr {
  return deltas.reduce<Expr>((acc, item) => (item ? add(acc, item) : acc), base);
}

function product(base: Expr, factors: readonly (Expr | undefined)[]): Expr {
  return factors.reduce<Expr>((acc, item) => (item ? mul(acc, item) : acc), base);
}

export const MIN_SCALE = 0.01;
export const MAX_SCALE = 4;

/** Build the channels for one clip. */
export function buildClipChannels(
  source: ImageClip | VideoClip,
  options: ChannelOptions,
): ClipChannels {
  const durationMs = source.durationMs;
  const durationSec = durationMs / 1000;
  // Animation time never runs past the clip end, so a held outgoing frame stays still.
  const tc: Expr = options.role === "main" ? min(T, num(durationSec)) : num(durationSec);

  const transform = source.transform;
  const motion = source.motion;

  const animationDeltas: Delta[] = [
    cameraContribution(source.animation, durationMs, tc),
    entranceContribution(motion.entrance, tc),
    emphasisContribution(motion.emphasis, tc),
    customContribution(motion.custom, tc),
    exitContribution(motion.exit, durationMs, tc),
  ];

  const transitionDeltas: TransitionDelta[] = [];
  if (options.role === "main" && options.incoming) {
    transitionDeltas.push(transitionContribution("incoming", options.incoming, T));
  }
  if (options.role === "outgoing" && options.leaving) {
    transitionDeltas.push(transitionContribution("outgoing", options.leaving, T));
  }
  const deltas: TransitionDelta[] = [...animationDeltas, ...transitionDeltas];

  // Keyframes replace the clip's static value for their property.
  const kf = motion.keyframes;
  const kx = keyframeTrackExpr(kf, "x", 1, tc);
  const ky = keyframeTrackExpr(kf, "y", 1, tc);
  const ksx = keyframeTrackExpr(kf, "scaleX", 1 / 100, tc);
  const ksy = keyframeTrackExpr(kf, "scaleY", 1 / 100, tc);
  const krot = keyframeTrackExpr(kf, "rotation", 1, tc);
  const kop = keyframeTrackExpr(kf, "opacity", 1 / 100, tc);

  const baseScale = transform.scale / 100;
  const x = sum(kx ?? num(transform.x), deltas.map((d) => d.x));
  const y = sum(ky ?? num(transform.y), deltas.map((d) => d.y));
  const scaleX = clip(
    product(ksx ?? num(baseScale), deltas.map((d) => d.scaleX)),
    MIN_SCALE,
    MAX_SCALE,
  );
  const scaleY = clip(
    product(ksy ?? num(baseScale), deltas.map((d) => d.scaleY)),
    MIN_SCALE,
    MAX_SCALE,
  );
  const rotation = sum(krot ?? num(transform.rotation), deltas.map((d) => d.rotation));
  const opacity = clip(
    product(kop ?? num(transform.opacity / 100), deltas.map((d) => d.opacity)),
    0,
    1,
  );
  const blur = clip(sum(num(0), deltas.map((d) => d.blur)), 0, 1);

  let mask: MaskSpec | null = null;
  let backdrop: "black" | "white" | null = null;
  for (const delta of transitionDeltas) {
    if (delta.mask) mask = delta.mask;
    if (delta.backdrop) backdrop = delta.backdrop;
  }

  return { x, y, scaleX, scaleY, rotation, opacity, blur, mask, backdrop };
}

/** True when nothing about the channels depends on time. */
export function isStaticChannels(channels: ClipChannels): boolean {
  return (
    isConstant(channels.x) &&
    isConstant(channels.y) &&
    isConstant(channels.scaleX) &&
    isConstant(channels.scaleY) &&
    isConstant(channels.rotation) &&
    isConstant(channels.opacity) &&
    isConstant(channels.blur) &&
    channels.mask === null
  );
}
