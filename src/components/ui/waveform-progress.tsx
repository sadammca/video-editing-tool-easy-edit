import * as React from "react";

import { cn } from "@/lib/utils";

const DEFAULT_BARS = 56;

/** Deterministic audio-like bar heights (25-100%) so SSR and client render identically. */
function barHeight(index: number): number {
  const wave =
    Math.sin(index * 0.9) * 0.35 + Math.sin(index * 0.37 + 1.3) * 0.25 + Math.sin(index * 2.1) * 0.15;
  return Math.max(25, Math.min(100, Math.round(60 + wave * 55)));
}

export interface WaveformProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 0-100, or null when progress is unknown (bars animate as a sweep). */
  percent: number | null;
  bars?: number;
  /** Accessible name for the progress bar. */
  label: string;
}

/**
 * Progress shown as an audio waveform: bars fill left to right as `percent` increases.
 * Reflects real progress only; `percent={null}` shows an indeterminate sweep instead of
 * a made-up number. Motion respects `prefers-reduced-motion`.
 */
export function WaveformProgress({
  percent,
  bars = DEFAULT_BARS,
  label,
  className,
  ...props
}: WaveformProgressProps) {
  const known = percent !== null;
  const clamped = known ? Math.max(0, Math.min(100, percent)) : 0;
  const filledBars = Math.floor((clamped / 100) * bars);
  const partial = known && clamped > 0 && clamped < 100 ? filledBars : -1;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(clamped) : undefined}
      aria-valuetext={known ? `${Math.round(clamped)}%` : "In progress"}
      className={cn("flex h-10 items-center gap-[2px]", className)}
      {...props}
    >
      {Array.from({ length: bars }, (_, index) => {
        const filled = known && index < filledBars;
        const frontier = index === partial;
        return (
          <span
            key={index}
            aria-hidden
            className={cn(
              "min-w-[2px] flex-1 rounded-full transition-colors duration-200",
              filled || frontier ? "bg-primary" : "bg-border",
              frontier && "motion-safe:animate-pulse",
              !known && "bg-primary/60 motion-safe:animate-pulse",
            )}
            style={{
              height: `${barHeight(index)}%`,
              animationDelay: !known ? `${(index % 12) * 90}ms` : undefined,
            }}
          />
        );
      })}
    </div>
  );
}
