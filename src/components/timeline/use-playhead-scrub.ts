"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

import type { EditorAction } from "@/features/video-editor/editor-store";
import { snapMsToFrame } from "@/lib/composition/time";
import {
  SCRUB_DRAG_THRESHOLD_PX,
  autoScrollVelocity,
  clientXToTimelineX,
  msToTimelineX,
  timelineXToMs,
  type TimelineViewport,
} from "@/lib/timeline/playhead";

interface ScrubOptions {
  /** The horizontally scrolling timeline container. */
  scrollRef: RefObject<HTMLDivElement | null>;
  pixelsPerSecond: number;
  fps: number;
  durationMs: number;
  playheadMs: number;
  /** Sticky track-label column width (responsive). */
  labelWidthPx: number;
  dispatch: Dispatch<EditorAction>;
}

interface ActiveScrub {
  pointerId: number;
  captureTarget: Element;
  startClientX: number;
  clientX: number;
  /** Distance (timeline px) between the pointer and the playhead at press. */
  grabOffsetPx: number;
  moved: boolean;
  lastMs: number | null;
  lastFrameTime: number;
  scrollRemainder: number;
  raf: number;
  previousUserSelect: string;
  previousCursor: string;
}

export interface PlayheadScrubHandlers {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => void;
}

/**
 * Pointer-driven playhead scrubbing for the timeline ruler, the playhead
 * handle and the playhead line. Uses pointer events with pointer capture so
 * mouse, pen and touch behave identically, snaps to frames, pauses playback
 * and auto-scrolls the timeline when the pointer nears its edges.
 *
 * Pointer moves are coalesced into one editor update per animation frame.
 */
export function usePlayheadScrub(options: ScrubOptions) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const activeRef = useRef<ActiveScrub | null>(null);
  // Indirection so the frame loop can re-schedule itself.
  const frameRef = useRef<(now: number) => void>(() => undefined);
  const scheduleFrame = useCallback(
    () => requestAnimationFrame((now) => frameRef.current(now)),
    [],
  );
  const [dragging, setDragging] = useState(false);

  const readViewport = useCallback((): {
    element: HTMLDivElement;
    viewport: TimelineViewport;
  } | null => {
    const element = latest.current.scrollRef.current;
    if (!element) {
      return null;
    }
    const rect = element.getBoundingClientRect();
    const left = rect.left + element.clientLeft;
    return {
      element,
      viewport: {
        left,
        right: left + element.clientWidth,
        scrollLeft: element.scrollLeft,
      },
    };
  }, []);

  /** Frame-snapped, clamped timeline time for a pointer position. */
  const timeForClientX = useCallback(
    (clientX: number, grabOffsetPx = 0): number | null => {
      const view = readViewport();
      if (!view) {
        return null;
      }
      const { pixelsPerSecond, fps, durationMs, labelWidthPx } = latest.current;
      const x = clientXToTimelineX(clientX, view.viewport, labelWidthPx) - grabOffsetPx;
      const snapped = snapMsToFrame(timelineXToMs(x, pixelsPerSecond), fps);
      return Math.max(0, Math.min(durationMs, snapped));
    },
    [readViewport],
  );

  const commitSeek = useCallback((ms: number) => {
    latest.current.dispatch({ type: "SET_PLAYHEAD", playheadMs: ms, pause: true });
  }, []);

  const stopScrub = useCallback((applyFinalSeek: boolean, clientX?: number) => {
    const active = activeRef.current;
    if (!active) {
      return;
    }
    activeRef.current = null;
    cancelAnimationFrame(active.raf);
    if (applyFinalSeek && clientX !== undefined) {
      const ms = timeForClientX(clientX, active.grabOffsetPx);
      if (ms !== null && ms !== active.lastMs) {
        commitSeek(ms);
      }
    }
    try {
      if (active.captureTarget.hasPointerCapture?.(active.pointerId)) {
        active.captureTarget.releasePointerCapture(active.pointerId);
      }
    } catch {
      // The pointer may already be gone (e.g. touch cancelled).
    }
    document.body.style.userSelect = active.previousUserSelect;
    document.body.style.cursor = active.previousCursor;
    setDragging(false);
  }, [commitSeek, timeForClientX]);

  const runFrame = useCallback(
    (now: number) => {
      const active = activeRef.current;
      if (!active) {
        return;
      }
      const view = readViewport();
      if (view) {
        if (active.moved) {
          const dtSeconds = Math.min(64, Math.max(0, now - active.lastFrameTime)) / 1000;
          const velocity = autoScrollVelocity(active.clientX, view.viewport, {
            labelWidthPx: latest.current.labelWidthPx,
          });
          if (velocity !== 0) {
            const travel = velocity * dtSeconds + active.scrollRemainder;
            const whole = Math.trunc(travel);
            active.scrollRemainder = travel - whole;
            if (whole !== 0) {
              view.element.scrollLeft += whole;
            }
          } else {
            active.scrollRemainder = 0;
          }
        }
        active.lastFrameTime = now;
        const ms = timeForClientX(active.clientX, active.grabOffsetPx);
        if (ms !== null && ms !== active.lastMs) {
          active.lastMs = ms;
          commitSeek(ms);
        }
      }
      active.raf = scheduleFrame();
    },
    [commitSeek, readViewport, scheduleFrame, timeForClientX],
  );

  useEffect(() => {
    frameRef.current = runFrame;
  }, [runFrame]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (activeRef.current) {
        return;
      }
      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }
      const view = readViewport();
      if (!view) {
        return;
      }
      // Stops compatibility mouse events (and with them text selection).
      event.preventDefault();

      const { pixelsPerSecond, playheadMs, labelWidthPx } = latest.current;
      const grabbed =
        event.target instanceof Element &&
        event.target.closest("[data-playhead-grab]") !== null;
      const grabOffsetPx = grabbed
        ? clientXToTimelineX(event.clientX, view.viewport, labelWidthPx) -
          msToTimelineX(playheadMs, pixelsPerSecond)
        : 0;

      // Move keyboard focus here so arrow keys act on the playhead afterwards.
      event.currentTarget.focus?.({ preventScroll: true });
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Not supported (e.g. jsdom); window-level events still work in browsers.
      }

      activeRef.current = {
        pointerId: event.pointerId,
        captureTarget: event.currentTarget,
        startClientX: event.clientX,
        clientX: event.clientX,
        grabOffsetPx,
        moved: false,
        lastMs: null,
        lastFrameTime: performance.now(),
        scrollRemainder: 0,
        raf: 0,
        previousUserSelect: document.body.style.userSelect,
        previousCursor: document.body.style.cursor,
      };
      document.body.style.userSelect = "none";

      const ms = timeForClientX(event.clientX, grabOffsetPx);
      if (ms !== null) {
        activeRef.current.lastMs = ms;
        commitSeek(ms);
      }
      activeRef.current.raf = scheduleFrame();
    },
    [commitSeek, readViewport, scheduleFrame, timeForClientX],
  );

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const active = activeRef.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    active.clientX = event.clientX;
    if (!active.moved && Math.abs(event.clientX - active.startClientX) >= SCRUB_DRAG_THRESHOLD_PX) {
      active.moved = true;
      document.body.style.cursor = "grabbing";
      setDragging(true);
    }
  }, []);

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const active = activeRef.current;
      if (!active || active.pointerId !== event.pointerId) {
        return;
      }
      stopScrub(true, event.clientX);
    },
    [stopScrub],
  );

  const onPointerCancel = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const active = activeRef.current;
      if (!active || active.pointerId !== event.pointerId) {
        return;
      }
      stopScrub(false);
    },
    [stopScrub],
  );

  // Seek to a pointer position without starting a drag (click on empty space).
  const seekToClientX = useCallback(
    (clientX: number) => {
      const ms = timeForClientX(clientX);
      if (ms !== null) {
        commitSeek(ms);
      }
    },
    [commitSeek, timeForClientX],
  );

  useEffect(
    () => () => {
      stopScrub(false);
    },
    [stopScrub],
  );

  const bind = useMemo<PlayheadScrubHandlers>(
    () => ({
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture: onPointerCancel,
    }),
    [onPointerCancel, onPointerDown, onPointerMove, onPointerUp],
  );

  return { dragging, bind, seekToClientX };
}
