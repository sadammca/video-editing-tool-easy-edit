import type { EditorAction } from "@/features/video-editor/editor-store";

import { TIMELINE_LABEL_WIDTH_PX } from "./constants";

/** Width of the edge zones (px) that trigger auto-scroll while scrubbing. */
export const AUTOSCROLL_ZONE_PX = 64;
/** Maximum auto-scroll speed in pixels per second. */
export const AUTOSCROLL_MAX_PX_PER_SECOND = 1600;
/** Pointer travel (px) before a press on the ruler counts as a drag. */
export const SCRUB_DRAG_THRESHOLD_PX = 3;
/** Margin kept between the playhead and the visible edges when following it. */
export const FOLLOW_MARGIN_PX = 48;

export interface TimelineViewport {
  /** Left edge of the scroll container in client coordinates. */
  left: number;
  /** Right edge of the scroll container in client coordinates. */
  right: number;
  /** Current horizontal scroll offset of the scroll container. */
  scrollLeft: number;
}

/**
 * Convert a pointer x position (client coordinates) into an x offset inside
 * the scrollable timeline content, measured from time zero.
 */
export function clientXToTimelineX(
  clientX: number,
  viewport: Pick<TimelineViewport, "left" | "scrollLeft">,
  labelWidthPx: number = TIMELINE_LABEL_WIDTH_PX,
): number {
  return clientX - viewport.left + viewport.scrollLeft - labelWidthPx;
}

/** Convert a timeline x offset (px from time zero) into milliseconds. */
export function timelineXToMs(x: number, pixelsPerSecond: number): number {
  return (x / Math.max(1, pixelsPerSecond)) * 1000;
}

/** Convert milliseconds into a timeline x offset (px from time zero). */
export function msToTimelineX(ms: number, pixelsPerSecond: number): number {
  return (ms / 1000) * pixelsPerSecond;
}

/**
 * Auto-scroll velocity in px/second for a pointer at `clientX`. Negative
 * scrolls left, positive scrolls right and zero means the pointer is outside
 * of both edge zones. The sticky label column is not part of the visible
 * timeline area, so the left zone starts after it.
 */
export function autoScrollVelocity(
  clientX: number,
  viewport: Pick<TimelineViewport, "left" | "right">,
  options: {
    labelWidthPx?: number;
    zonePx?: number;
    maxPxPerSecond?: number;
  } = {},
): number {
  const labelWidth = options.labelWidthPx ?? TIMELINE_LABEL_WIDTH_PX;
  const zone = options.zonePx ?? AUTOSCROLL_ZONE_PX;
  const maxSpeed = options.maxPxPerSecond ?? AUTOSCROLL_MAX_PX_PER_SECOND;
  const visibleLeft = viewport.left + labelWidth;
  const visibleRight = viewport.right;

  if (visibleRight - visibleLeft < zone * 2) {
    return 0;
  }
  const leftEdge = visibleLeft + zone;
  if (clientX < leftEdge) {
    const depth = Math.min(1, (leftEdge - clientX) / zone);
    return -maxSpeed * depth * depth;
  }
  const rightEdge = visibleRight - zone;
  if (clientX > rightEdge) {
    const depth = Math.min(1, (clientX - rightEdge) / zone);
    return maxSpeed * depth * depth;
  }
  return 0;
}

/**
 * New `scrollLeft` that keeps the playhead inside the visible timeline area
 * (the part not covered by the sticky label column), or `null` when it is
 * already visible. Jumps are paged so playback does not scroll every frame.
 */
export function followPlayheadScrollLeft(input: {
  playheadX: number;
  scrollLeft: number;
  clientWidth: number;
  maxScrollLeft: number;
  labelWidthPx?: number;
  marginPx?: number;
}): number | null {
  const labelWidth = input.labelWidthPx ?? TIMELINE_LABEL_WIDTH_PX;
  const margin = input.marginPx ?? FOLLOW_MARGIN_PX;
  const visibleWidth = input.clientWidth - labelWidth;
  if (visibleWidth <= margin * 2) {
    return null;
  }
  // Playhead position relative to the visible timeline area.
  const relative = input.playheadX - input.scrollLeft;
  if (relative >= margin && relative <= visibleWidth - margin) {
    return null;
  }
  const target =
    relative < margin
      ? input.playheadX - margin - visibleWidth * 0.25
      : input.playheadX - margin;
  return Math.max(0, Math.min(Math.max(0, input.maxScrollLeft), target));
}

/** Seconds moved by Shift + Arrow. */
export const SHIFT_STEP_SECONDS = 1;

/**
 * Map a keyboard event to an editor action for the playhead:
 * Left/Right step one frame, Shift + Left/Right step one second,
 * Home/End jump to the start/end and Space toggles playback.
 * Returns `null` for keys the playhead does not handle.
 */
export function playheadKeyToAction(
  event: { key: string; shiftKey: boolean },
  options: { fps: number },
): EditorAction | null {
  const fps = Number.isFinite(options.fps) && options.fps > 0 ? options.fps : 30;
  switch (event.key) {
    case "ArrowLeft":
      return {
        type: "NUDGE_PLAYHEAD",
        deltaFrames: event.shiftKey ? -Math.round(fps * SHIFT_STEP_SECONDS) : -1,
        fps,
      };
    case "ArrowRight":
      return {
        type: "NUDGE_PLAYHEAD",
        deltaFrames: event.shiftKey ? Math.round(fps * SHIFT_STEP_SECONDS) : 1,
        fps,
      };
    case "Home":
      return { type: "SET_PLAYHEAD", playheadMs: 0 };
    case "End":
      return { type: "SET_PLAYHEAD", playheadMs: Number.POSITIVE_INFINITY };
    case " ":
    case "Spacebar":
      return { type: "TOGGLE_PLAY" };
    default:
      return null;
  }
}
