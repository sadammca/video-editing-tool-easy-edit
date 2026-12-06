"use client";

import { memo } from "react";

import { cn } from "@/lib/utils";

import type { PlayheadScrubHandlers } from "./use-playhead-scrub";

const SMOOTH_TRANSITION = "transform 120ms cubic-bezier(0.2, 0, 0, 1)";

function positionStyle(x: number, smooth: boolean): React.CSSProperties {
  return {
    transform: `translate3d(${x}px, 0, 0)`,
    transition: smooth ? SMOOTH_TRANSITION : "none",
  };
}

interface PlayheadHandleProps {
  /** Playhead x offset inside the timeline content (includes the label column). */
  x: number;
  dragging: boolean;
  /** Animate position changes (seeks) but never while dragging or playing. */
  smooth: boolean;
  /** Timestamp shown next to the playhead while dragging. */
  label: string;
}

/**
 * Top part of the playhead, rendered inside the sticky ruler: a pointer-sized
 * handle with an enlarged invisible hit area, the first segment of the line,
 * and the timestamp bubble shown while dragging. It does not own pointer
 * handlers: presses bubble to the ruler, which marks grabs through
 * `data-playhead-grab`.
 *
 * Stacking: the line sits above clips (z 5) but below the sticky ruler and
 * track-label column (`--z-sticky`), so it slides underneath them.
 */
export const PlayheadHandle = memo(function PlayheadHandle({
  x,
  dragging,
  smooth,
  label,
}: PlayheadHandleProps) {
  return (
    <div
      className="pointer-events-none absolute left-0 top-0 h-full motion-reduce:!transition-none"
      style={positionStyle(x, smooth)}
      data-timeline-playhead-handle
    >
      <span
        aria-hidden
        className="absolute bottom-0 left-0 top-3 w-0.5 -translate-x-1/2 bg-primary"
      />
      <div
        data-playhead-grab
        className={cn(
          "group pointer-events-auto absolute left-0 top-0 h-full w-6 -translate-x-1/2 touch-none select-none",
          dragging ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        <span
          className={cn(
            "absolute left-1/2 top-0.5 h-4 w-3 -translate-x-1/2 origin-top bg-primary transition-[transform,filter] duration-100",
            "[clip-path:polygon(0_0,100%_0,100%_62%,50%_100%,0_62%)]",
            "group-hover:scale-110 group-hover:brightness-125",
            dragging && "scale-110 brightness-125",
          )}
        />
      </div>
      {dragging ? (
        <span
          role="status"
          className="pointer-events-none absolute left-0 top-full z-[1] mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary-foreground shadow-lg"
          data-timeline-playhead-time
        >
          {label}
        </span>
      ) : null}
    </div>
  );
});

interface PlayheadLineProps {
  x: number;
  smooth: boolean;
  bind: PlayheadScrubHandlers;
}

/**
 * Playhead line across the track area. The visible line ignores pointer
 * events. A separate, wider hit target sits *below* the clips (and their trim
 * handles), so the line can be grabbed on empty timeline space without ever
 * blocking clip selection, dragging or trimming.
 */
export const PlayheadLine = memo(function PlayheadLine({ x, smooth, bind }: PlayheadLineProps) {
  return (
    <>
      <div
        className="pointer-events-none absolute left-0 top-0 z-[5] h-full motion-reduce:!transition-none"
        style={positionStyle(x, smooth)}
        aria-hidden
        data-timeline-playhead
      >
        <span className="absolute inset-y-0 left-0 w-0.5 -translate-x-1/2 bg-primary" />
      </div>
      <div
        className="pointer-events-none absolute left-0 top-0 z-0 h-full motion-reduce:!transition-none"
        style={positionStyle(x, smooth)}
        aria-hidden
      >
        <div
          data-playhead-grab
          {...bind}
          className="pointer-events-auto absolute left-0 top-0 h-full w-3 -translate-x-1/2 cursor-col-resize touch-none select-none"
        />
      </div>
    </>
  );
});
