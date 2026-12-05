import { MIN_CLIP_DURATION_MS } from "@/lib/composition/defaults";
import { snapMsToFrame } from "@/lib/composition/time";

/** Convert a horizontal pixel offset inside a bar of `barWidth` into source ms. */
export function pixelToSourceMs(
  clientX: number,
  barLeft: number,
  barWidth: number,
  sourceDurationMs: number,
): number {
  const width = Math.max(1, barWidth);
  const ratio = Math.max(0, Math.min(1, (clientX - barLeft) / width));
  return Math.round(ratio * Math.max(0, sourceDurationMs));
}

/** Convert a source timestamp into a 0–100 percentage of the full source duration. */
export function sourceMsToPercent(ms: number, sourceDurationMs: number): number {
  const duration = Math.max(1, sourceDurationMs);
  return Math.max(0, Math.min(100, (Math.max(0, ms) / duration) * 100));
}

export interface TrimRange {
  sourceInMs: number;
  sourceOutMs: number;
}

/**
 * Clamp a proposed `[in, out]` range to source bounds and the minimum kept
 * duration, then snap both edges to the nearest frame at `fps`.
 */
export function clampTrimRange(
  nextInMs: number,
  nextOutMs: number,
  sourceDurationMs: number,
  fps: number,
  playbackSpeed = 1,
): TrimRange {
  const speed = Number.isFinite(playbackSpeed) && playbackSpeed > 0 ? playbackSpeed : 1;
  const minSpan = Math.max(1, Math.round(MIN_CLIP_DURATION_MS * speed));
  const maxOut = Math.max(minSpan, sourceDurationMs);
  let sourceInMs = Math.max(0, Math.min(maxOut - minSpan, Math.round(nextInMs)));
  let sourceOutMs = Math.max(sourceInMs + minSpan, Math.min(maxOut, Math.round(nextOutMs)));
  sourceInMs = snapMsToFrame(sourceInMs, fps);
  sourceOutMs = snapMsToFrame(sourceOutMs, fps);
  if (sourceOutMs - sourceInMs < minSpan) {
    sourceOutMs = Math.min(maxOut, sourceInMs + minSpan);
    if (sourceOutMs - sourceInMs < minSpan) {
      sourceInMs = Math.max(0, sourceOutMs - minSpan);
    }
  }
  return { sourceInMs, sourceOutMs };
}

/**
 * Slide a kept range by `deltaMs` without changing its length, clamped so both
 * edges stay inside `[0, sourceDurationMs]`.
 */
export function slideTrimRange(
  sourceInMs: number,
  sourceOutMs: number,
  deltaMs: number,
  sourceDurationMs: number,
  fps: number,
  playbackSpeed = 1,
): TrimRange {
  const speed = Number.isFinite(playbackSpeed) && playbackSpeed > 0 ? playbackSpeed : 1;
  const minSpan = Math.max(1, Math.round(MIN_CLIP_DURATION_MS * speed));
  const length = Math.max(minSpan, Math.round(sourceOutMs - sourceInMs));
  const maxOut = Math.max(length, sourceDurationMs);
  const maxIn = Math.max(0, maxOut - length);
  let nextIn = snapMsToFrame(
    Math.max(0, Math.min(maxIn, Math.round(sourceInMs + deltaMs))),
    fps,
  );
  if (nextIn > maxIn) {
    nextIn = maxIn;
  }
  return { sourceInMs: nextIn, sourceOutMs: Math.min(maxOut, nextIn + length) };
}
