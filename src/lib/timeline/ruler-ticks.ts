/** Preferred horizontal gap between major ruler labels, in pixels. */
const TARGET_MAJOR_PX = 80;
const MIN_MAJOR_PX = 56;
const MAX_MAJOR_PX = 120;

/** Nice major step sizes in seconds (largest first for searching). */
const MAJOR_STEPS_SECONDS = [
  300, 120, 60, 30, 10, 5, 2, 1, 0.5, 0.2, 0.1, 1 / 30, 1 / 60,
] as const;

export interface RulerTick {
  /** Time in seconds from the timeline origin. */
  second: number;
  /** True when this tick should show a timecode label. */
  major: boolean;
}

/**
 * Pick a major step (seconds) so labels land roughly every TARGET_MAJOR_PX
 * at the current pixels-per-second zoom.
 */
export function chooseMajorStepSeconds(pixelsPerSecond: number): number {
  const pps = Math.max(1, pixelsPerSecond);
  for (const step of MAJOR_STEPS_SECONDS) {
    const px = step * pps;
    if (px >= MIN_MAJOR_PX && px <= MAX_MAJOR_PX) {
      return step;
    }
    if (px < MIN_MAJOR_PX) {
      // Prefer the previous (larger) step if it was closer to the target.
      const index = MAJOR_STEPS_SECONDS.indexOf(step);
      const previous = index > 0 ? MAJOR_STEPS_SECONDS[index - 1]! : step;
      const previousPx = previous * pps;
      if (Math.abs(previousPx - TARGET_MAJOR_PX) <= Math.abs(px - TARGET_MAJOR_PX)) {
        return previous;
      }
      return step;
    }
  }
  return MAJOR_STEPS_SECONDS[MAJOR_STEPS_SECONDS.length - 1]!;
}

/**
 * Build major and minor ticks covering `[0, durationSeconds]` (at least 10s of
 * empty space so a blank timeline still shows a usable ruler).
 */
export function buildRulerTicks(
  durationSeconds: number,
  pixelsPerSecond: number,
  options: { minorDivisions?: number } = {},
): RulerTick[] {
  const majorStep = chooseMajorStepSeconds(pixelsPerSecond);
  const minorDivisions = Math.max(1, options.minorDivisions ?? 5);
  const minorStep = majorStep / minorDivisions;
  const end = Math.max(durationSeconds, 10);
  const ticks: RulerTick[] = [];

  // Avoid floating-point drift by iterating on an integer index.
  const totalMinors = Math.ceil(end / minorStep + 1e-9);
  for (let i = 0; i <= totalMinors; i += 1) {
    const second = Number((i * minorStep).toFixed(6));
    if (second > end + 1e-6) {
      break;
    }
    const majorIndex = Math.round(second / majorStep);
    const isMajor = Math.abs(majorIndex * majorStep - second) < 1e-6;
    ticks.push({ second, major: isMajor });
  }

  return ticks;
}
