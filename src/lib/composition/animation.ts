import type {
  AnimationPreset,
  AnimationSettings,
  CompositionTransform,
  EasingId,
  ImageClip,
} from "@/types/composition";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export interface AnimationPresetOption {
  value: AnimationPreset;
  label: string;
  group: "Ken Burns" | "Motion" | "Custom" | "None";
}

export const ANIMATION_PRESETS: readonly AnimationPresetOption[] = [
  { value: "none", label: "None", group: "None" },
  { value: "ken-burns-in", label: "Slow zoom in", group: "Ken Burns" },
  { value: "ken-burns-out", label: "Slow zoom out", group: "Ken Burns" },
  { value: "pan-left", label: "Pan left", group: "Ken Burns" },
  { value: "pan-right", label: "Pan right", group: "Ken Burns" },
  { value: "pan-up", label: "Pan up", group: "Ken Burns" },
  { value: "pan-down", label: "Pan down", group: "Ken Burns" },
  { value: "custom-pan-zoom", label: "Custom pan & zoom", group: "Custom" },
  { value: "fade-in", label: "Fade in", group: "Motion" },
  { value: "fade-out", label: "Fade out", group: "Motion" },
  { value: "slide-in", label: "Slide in", group: "Motion" },
  { value: "slide-out", label: "Slide out", group: "Motion" },
  { value: "scale-in", label: "Scale in", group: "Motion" },
  { value: "scale-out", label: "Scale out", group: "Motion" },
];

export const EASING_OPTIONS: readonly { value: EasingId; label: string }[] = [
  { value: "linear", label: "Linear" },
  { value: "ease-in", label: "Ease in" },
  { value: "ease-out", label: "Ease out" },
  { value: "ease-in-out", label: "Ease in-out" },
];

interface Point {
  scale: number;
  x: number;
  y: number;
}

function ease(value: number, easing: EasingId): number {
  const t = clamp(value, 0, 1);
  switch (easing) {
    case "ease-in":
      return t * t;
    case "ease-out":
      return 1 - (1 - t) * (1 - t);
    case "ease-in-out":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    default:
      return t;
  }
}

function animationLengthMs(clip: ImageClip): number {
  const configured = clip.animation.durationMs > 0
    ? clip.animation.durationMs
    : clip.durationMs;
  return Math.max(1, Math.min(configured, clip.durationMs));
}

/**
 * Progress of an animation at a local clip time. This is shared by preview and
 * export so both derive exactly the same value.
 */
export function animationProgress(
  clip: ImageClip,
  localTimeMs: number,
): number {
  const duration = animationLengthMs(clip);
  const speed = Number.isFinite(clip.animation.speed) && clip.animation.speed > 0
    ? clip.animation.speed
    : 1;
  const raw = clamp((Math.max(0, localTimeMs) / duration) * speed, 0, 1);
  return ease(raw, clip.animation.easing);
}

export function startEndForAnimation(
  animation: AnimationSettings,
): { start: Point; end: Point } {
  switch (animation.preset) {
    case "ken-burns-in":
      return { start: { scale: 100, x: 0, y: 0 }, end: { scale: 115, x: 0, y: 0 } };
    case "ken-burns-out":
      return { start: { scale: 115, x: 0, y: 0 }, end: { scale: 100, x: 0, y: 0 } };
    case "pan-left":
      return { start: { scale: 112, x: 5, y: 0 }, end: { scale: 112, x: -5, y: 0 } };
    case "pan-right":
      return { start: { scale: 112, x: -5, y: 0 }, end: { scale: 112, x: 5, y: 0 } };
    case "pan-up":
      return { start: { scale: 112, x: 0, y: 5 }, end: { scale: 112, x: 0, y: -5 } };
    case "pan-down":
      return { start: { scale: 112, x: 0, y: -5 }, end: { scale: 112, x: 0, y: 5 } };
    case "custom-pan-zoom":
      return {
        start: {
          scale: animation.custom.startScale,
          x: animation.custom.startX,
          y: animation.custom.startY,
        },
        end: {
          scale: animation.custom.endScale,
          x: animation.custom.endX,
          y: animation.custom.endY,
        },
      };
    default:
      return { start: { scale: 100, x: 0, y: 0 }, end: { scale: 100, x: 0, y: 0 } };
  }
}

/**
 * Apply a deterministic animation to a base transform. No CSS animation is
 * involved; the returned values are the exact values used by the renderer.
 */
export function applyAnimation(
  base: CompositionTransform,
  animation: AnimationSettings,
  progress: number,
): CompositionTransform {
  const { start, end } = startEndForAnimation(animation);
  const t = clamp(progress, 0, 1);
  const lerp = (a: number, b: number) => a + (b - a) * t;

  switch (animation.preset) {
    case "none":
      return base;
    case "fade-in":
      return { ...base, opacity: base.opacity * t };
    case "fade-out":
      return { ...base, opacity: base.opacity * (1 - t) };
    case "slide-in":
      return { ...base, x: base.x - 30 * (1 - t), opacity: base.opacity * t };
    case "slide-out":
      return { ...base, x: base.x + 30 * t, opacity: base.opacity * (1 - t) };
    case "scale-in":
      return { ...base, scale: base.scale * (0.8 + 0.2 * t), opacity: base.opacity * t };
    case "scale-out":
      return { ...base, scale: base.scale * (1.2 - 0.2 * t), opacity: base.opacity * (1 - t) };
    default:
      return {
        ...base,
        scale: base.scale * (lerp(start.scale, end.scale) / 100),
        x: base.x + lerp(start.x, end.x),
        y: base.y + lerp(start.y, end.y),
      };
  }
}

export function evaluateImageTransform(
  clip: ImageClip,
  localTimeMs: number,
): CompositionTransform {
  const progress = animationProgress(clip, localTimeMs);
  return applyAnimation(clip.transform, clip.animation, progress);
}

export function resetAnimation(clip: ImageClip): ImageClip {
  return {
    ...clip,
    animation: {
      preset: "none",
      durationMs: clip.durationMs,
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
    },
  };
}
