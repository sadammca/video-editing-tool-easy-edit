import type { VideoClip } from "@/types/composition";

/** Duration of a single frame in milliseconds at `fps`. */
export function frameDurationMs(fps: number): number {
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : 30;
  return 1000 / safeFps;
}

/** Convert an integer millisecond timestamp to the nearest frame index. */
export function msToFrameIndex(ms: number, fps: number): number {
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : 30;
  return Math.max(0, Math.round((Math.max(0, ms) * safeFps) / 1000));
}

/** Convert a frame index back to integer milliseconds without drift. */
export function frameIndexToMs(frameIndex: number, fps: number): number {
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : 30;
  return Math.max(0, Math.round((Math.max(0, frameIndex) * 1000) / safeFps));
}

/** Snap a millisecond timestamp to the nearest frame boundary at `fps`. */
export function snapMsToFrame(ms: number, fps: number): number {
  return frameIndexToMs(msToFrameIndex(ms, fps), fps);
}

/** Step forward or backward by `deltaFrames` from `ms` using integer frame indices. */
export function stepFrameMs(ms: number, deltaFrames: number, fps: number): number {
  const currentFrame = msToFrameIndex(ms, fps);
  return frameIndexToMs(Math.max(0, currentFrame + Math.trunc(deltaFrames)), fps);
}

/** Compute timeline duration in integer milliseconds for a video clip segment. */
export function computeVideoTimelineDurationMs(
  sourceInMs: number,
  sourceOutMs: number,
  playbackSpeed = 1,
): number {
  const speed = Number.isFinite(playbackSpeed) && playbackSpeed > 0 ? playbackSpeed : 1;
  const span = Math.max(0, Math.round(sourceOutMs) - Math.round(sourceInMs));
  return Math.max(1, Math.round(span / speed));
}

/** Convert a timeline timestamp inside `clip` into the corresponding source timestamp. */
export function timelineToSourceMs(
  clip: Pick<VideoClip, "startMs" | "durationMs" | "sourceInMs" | "sourceOutMs" | "playbackSpeed">,
  timelineMs: number,
): number {
  const localTimelineMs = Math.max(0, Math.min(clip.durationMs, timelineMs - clip.startMs));
  const speed = Number.isFinite(clip.playbackSpeed) && clip.playbackSpeed > 0 ? clip.playbackSpeed : 1;
  const rawSource = Math.round(clip.sourceInMs + localTimelineMs * speed);
  return Math.max(clip.sourceInMs, Math.min(clip.sourceOutMs, rawSource));
}

/** Convert a source timestamp inside `clip` into its project timeline timestamp. */
export function sourceToTimelineMs(
  clip: Pick<VideoClip, "startMs" | "durationMs" | "sourceInMs" | "sourceOutMs" | "playbackSpeed">,
  sourceMs: number,
): number {
  const clampedSource = Math.max(clip.sourceInMs, Math.min(clip.sourceOutMs, Math.round(sourceMs)));
  const speed = Number.isFinite(clip.playbackSpeed) && clip.playbackSpeed > 0 ? clip.playbackSpeed : 1;
  const localTimeline = Math.round((clampedSource - clip.sourceInMs) / speed);
  return clip.startMs + Math.max(0, Math.min(clip.durationMs, localTimeline));
}

/**
 * Format milliseconds as a frame-accurate timecode: `mm:ss:ff` (or
 * `hh:mm:ss:ff`), where `ff` is the frame within the current second at `fps`.
 */
export function formatFrameTimecode(ms: number, fps: number): string {
  const safeFps = Number.isFinite(fps) && fps > 0 ? fps : 30;
  const nominalFps = Math.max(1, Math.round(safeFps));
  const totalFrames = msToFrameIndex(ms, safeFps);
  const frames = totalFrames % nominalFps;
  const totalSeconds = Math.floor(totalFrames / nominalFps);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  const pad = (n: number) => n.toString().padStart(2, "0");
  const base = hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  return `${base}:${pad(frames)}`;
}

/** Format milliseconds as `mm:ss.mmm` or `hh:mm:ss.mmm` for precise editing. */
export function formatPreciseTimecode(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const millis = clamped % 1000;
  const totalSeconds = Math.floor(clamped / 1000);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  const pad2 = (n: number) => n.toString().padStart(2, "0");
  const pad3 = (n: number) => n.toString().padStart(3, "0");
  const base = hours > 0
    ? `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
    : `${pad2(minutes)}:${pad2(seconds)}`;
  return `${base}.${pad3(millis)}`;
}

/**
 * Parse a timecode string (`hh:mm:ss.mmm`, `mm:ss.mmm`, `ss.mmm`, `1250ms`, `2.5s`)
 * into integer milliseconds. Returns `null` if the string is invalid.
 */
export function parseTimecodeInput(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }
  if (trimmed.endsWith("ms")) {
    const val = Number(trimmed.slice(0, -2).trim());
    return Number.isFinite(val) && val >= 0 ? Math.round(val) : null;
  }
  if (trimmed.endsWith("s")) {
    const val = Number(trimmed.slice(0, -1).trim());
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 1000) : null;
  }
  const parts = trimmed.split(":");
  if (parts.length === 1) {
    const sec = Number(parts[0]);
    return Number.isFinite(sec) && sec >= 0 ? Math.round(sec * 1000) : null;
  }
  if (parts.length === 2 || parts.length === 3) {
    const nums = parts.map((p) => Number(p));
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      return null;
    }
    const [a, b, c] = parts.length === 3 ? [nums[0]!, nums[1]!, nums[2]!] : [0, nums[0]!, nums[1]!];
    // Fractional middle segment means concatenated garbage like "00:02.26700:02.000".
    if (parts.length === 3 && !Number.isInteger(b)) {
      return null;
    }
    if (b >= 60 || c >= 60) {
      return null;
    }
    return Math.round((a * 3600 + b * 60 + c) * 1000);
  }
  return null;
}
