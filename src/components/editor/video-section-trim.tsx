"use client";

import { useRef, useState } from "react";
import { Scissors, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  clampTrimRange,
  pixelToSourceMs,
  slideTrimRange,
  sourceMsToPercent,
} from "@/features/trimming/trim-bar-math";
import {
  applyVideoSections,
  type SectionTrimMode,
  type SourceSection,
} from "@/features/trimming/trim-operations";
import { useEditor } from "@/features/video-editor/editor-store";
import { MIN_CLIP_DURATION_MS } from "@/lib/composition/defaults";
import {
  formatPreciseTimecode,
  frameDurationMs,
  parseTimecodeInput,
  sourceToTimelineMs,
  timelineToSourceMs,
} from "@/lib/composition/time";
import type { MediaReference } from "@/types";
import type { VideoClip } from "@/types/composition";

import { InspectorField } from "./inspector-controls";
import { TrimThumbnailStrip } from "./video-trim-bar";

const HANDLE_WIDTH_PX = 12;

type DragMode = "in" | "out" | "slide";

interface DragState {
  mode: DragMode;
  pointerId: number;
  barLeft: number;
  barWidth: number;
  startClientX: number;
  startInMs: number;
  startOutMs: number;
}

function defaultSection(clip: VideoClip): SourceSection {
  const span = Math.max(MIN_CLIP_DURATION_MS, clip.sourceOutMs - clip.sourceInMs);
  const mid = Math.round((clip.sourceInMs + clip.sourceOutMs) / 2);
  const half = Math.min(Math.round(span / 4), Math.round(span / 2));
  return {
    startMs: Math.max(clip.sourceInMs, mid - half),
    endMs: Math.min(clip.sourceOutMs, mid + half),
  };
}

function clampSelection(
  next: SourceSection,
  clip: VideoClip,
  fps: number,
): SourceSection {
  const clipSpan = Math.max(MIN_CLIP_DURATION_MS, clip.sourceOutMs - clip.sourceInMs);
  const clamped = clampTrimRange(
    next.startMs - clip.sourceInMs,
    next.endMs - clip.sourceInMs,
    clipSpan,
    fps,
    clip.playbackSpeed,
  );
  return {
    startMs: clip.sourceInMs + clamped.sourceInMs,
    endMs: clip.sourceInMs + clamped.sourceOutMs,
  };
}

/**
 * Clideo-style section trim: drag a highlighted range on the clip, choose
 * Keep selected or Delete selected, queue multiple sections, then apply.
 */
export function VideoSectionTrim({
  clip,
  media,
  fps,
  onError,
  onApplied,
  variant = "panel",
}: {
  clip: VideoClip;
  media: MediaReference | null;
  fps: number;
  onError: (message: string | null) => void;
  /** Called after a successful keep/delete so the dock can close. */
  onApplied?: () => void;
  /** `dock` sits under the preview; `panel` sits in the trim inspector. */
  variant?: "dock" | "panel";
}) {
  return (
    <VideoSectionTrimInner
      key={`${clip.id}:${clip.sourceInMs}:${clip.sourceOutMs}:${variant}`}
      clip={clip}
      media={media}
      fps={fps}
      onError={onError}
      onApplied={onApplied}
      variant={variant}
    />
  );
}

function VideoSectionTrimInner({
  clip,
  media,
  fps,
  onError,
  onApplied,
  variant,
}: {
  clip: VideoClip;
  media: MediaReference | null;
  fps: number;
  onError: (message: string | null) => void;
  onApplied?: () => void;
  variant: "dock" | "panel";
}) {
  const { state, dispatch, updateComposition } = useEditor();
  const barRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const initial = defaultSection(clip);
  const initialStart = formatPreciseTimecode(initial.startMs);
  const initialEnd = formatPreciseTimecode(initial.endMs);
  const selectionRef = useRef<SourceSection>(initial);
  const startDraftRef = useRef(initialStart);
  const endDraftRef = useRef(initialEnd);

  const [selection, setSelection] = useState<SourceSection>(initial);
  const [startInput, setStartInput] = useState(initialStart);
  const [endInput, setEndInput] = useState(initialEnd);
  const [dragging, setDragging] = useState(false);
  const isDock = variant === "dock";
  const sourceDurationMs = Math.max(
    clip.sourceOutMs,
    clip.sourceDurationMs ?? clip.sourceOutMs,
    MIN_CLIP_DURATION_MS,
  );
  const rangeLabel =
    `${formatPreciseTimecode(selection.startMs)} – ${formatPreciseTimecode(selection.endMs)}`;

  const clipSpan = Math.max(MIN_CLIP_DURATION_MS, clip.sourceOutMs - clip.sourceInMs);

  const syncDrafts = (resolved: SourceSection) => {
    const start = formatPreciseTimecode(resolved.startMs);
    const end = formatPreciseTimecode(resolved.endMs);
    startDraftRef.current = start;
    endDraftRef.current = end;
    setStartInput(start);
    setEndInput(end);
  };

  const updateSelection = (next: SourceSection, previewEdge: "start" | "end" = "start") => {
    const resolved = clampSelection(next, clip, fps);
    selectionRef.current = resolved;
    setSelection(resolved);
    syncDrafts(resolved);
    dispatch({
      type: "SET_PLAYHEAD",
      playheadMs: sourceToTimelineMs(
        clip,
        previewEdge === "start" ? resolved.startMs : resolved.endMs,
      ),
    });
  };

  const beginDrag = (event: React.PointerEvent<HTMLElement>, dragMode: DragMode) => {
    if (event.button !== 0 || clip.locked) return;
    const bar = barRef.current;
    if (!bar) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = bar.getBoundingClientRect();
    const current = selectionRef.current;
    const drag: DragState = {
      mode: dragMode,
      pointerId: event.pointerId,
      barLeft: rect.left,
      barWidth: Math.max(1, rect.width),
      startClientX: event.clientX,
      startInMs: current.startMs,
      startOutMs: current.endMs,
    };
    dragRef.current = drag;
    setDragging(true);

    const localFromClientX = (clientX: number) => {
      const local = pixelToSourceMs(clientX, drag.barLeft, drag.barWidth, clipSpan);
      return clip.sourceInMs + local;
    };

    const applyFromClientX = (clientX: number) => {
      const at = localFromClientX(clientX);
      if (drag.mode === "in") {
        updateSelection({ startMs: at, endMs: drag.startOutMs }, "start");
        return;
      }
      if (drag.mode === "out") {
        updateSelection({ startMs: drag.startInMs, endMs: at }, "end");
        return;
      }
      const startAt = localFromClientX(drag.startClientX);
      const slid = slideTrimRange(
        drag.startInMs - clip.sourceInMs,
        drag.startOutMs - clip.sourceInMs,
        at - startAt,
        clipSpan,
        fps,
        clip.playbackSpeed,
      );
      updateSelection(
        {
          startMs: clip.sourceInMs + slid.sourceInMs,
          endMs: clip.sourceInMs + slid.sourceOutMs,
        },
        "start",
      );
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (dragRef.current?.pointerId !== moveEvent.pointerId) return;
      applyFromClientX(moveEvent.clientX);
    };
    const onUp = (upEvent: PointerEvent) => {
      if (dragRef.current?.pointerId !== upEvent.pointerId) return;
      applyFromClientX(upEvent.clientX);
      dragRef.current = null;
      setDragging(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const nudge = (edge: "in" | "out", deltaFrames: number) => {
    const step = frameDurationMs(fps) * deltaFrames;
    const current = selectionRef.current;
    if (edge === "in") {
      updateSelection({ startMs: current.startMs + step, endMs: current.endMs }, "start");
    } else {
      updateSelection({ startMs: current.startMs, endMs: current.endMs + step }, "end");
    }
  };

  /** Commit draft timecodes into the selection. Used by Enter / Apply / Add section. */
  const commitTimecodes = () => {
    const start = parseTimecodeInput(startDraftRef.current);
    const end = parseTimecodeInput(endDraftRef.current);
    if (start === null || end === null) {
      onError("Enter valid section start and end timecodes.");
      syncDrafts(selectionRef.current);
      return null;
    }
    onError(null);
    const resolved = clampSelection({ startMs: start, endMs: end }, clip, fps);
    selectionRef.current = resolved;
    setSelection(resolved);
    syncDrafts(resolved);
    return resolved;
  };

  const revertStartDraft = () => {
    const start = formatPreciseTimecode(selectionRef.current.startMs);
    startDraftRef.current = start;
    setStartInput(start);
  };

  const revertEndDraft = () => {
    const end = formatPreciseTimecode(selectionRef.current.endMs);
    endDraftRef.current = end;
    setEndInput(end);
  };

  const applyWithMode = (nextMode: SectionTrimMode) => {
    const committed = commitTimecodes() ?? selectionRef.current;
    let applyError: string | null = null;
    updateComposition((current) => {
      const outcome = applyVideoSections(current, clip.id, [committed], nextMode);
      if (outcome.error) {
        applyError = outcome.error;
        return current;
      }
      return outcome.composition;
    });
    if (applyError) {
      onError(applyError);
      return;
    }
    onError(null);
    onApplied?.();
  };

  const inPercent = sourceMsToPercent(selection.startMs - clip.sourceInMs, clipSpan);
  const outPercent = sourceMsToPercent(selection.endMs - clip.sourceInMs, clipSpan);
  const playheadLocal = timelineToSourceMs(clip, state.playheadMs) - clip.sourceInMs;
  const playheadPercent = sourceMsToPercent(playheadLocal, clipSpan);

  return (
    <div
      className={
        isDock
          ? "space-y-2 px-3 pb-2 pt-1"
          : "space-y-2.5 border-t border-border pt-2"
      }
      data-section-trim-variant={variant}
    >
      <p className="text-[11px] text-text-secondary">
        1. Drag the yellow handles to pick a part of the video. 2. Choose keep or
        delete below.
      </p>

      <div className="flex items-center justify-between gap-2 text-[10px] text-text-muted">
        <span className="font-mono">{formatPreciseTimecode(selection.startMs)}</span>
        <span className="rounded bg-warning/20 px-1.5 py-0.5 font-medium text-foreground">
          Selected {formatPreciseTimecode(selection.endMs - selection.startMs)}
        </span>
        <span className="font-mono">{formatPreciseTimecode(selection.endMs)}</span>
      </div>

      <div
        ref={barRef}
        role="group"
        aria-label="Section selection bar"
        data-section-bar
        className={
          "relative touch-none select-none overflow-hidden rounded-md border border-border bg-surface-2 " +
          " h-12" +
          (dragging ? " cursor-grabbing" : " cursor-default")
        }
      >
        <TrimThumbnailStrip media={media} sourceDurationMs={sourceDurationMs} />
        <div
          className="pointer-events-none absolute inset-y-0 left-0 bg-black/55"
          style={{ width: `${inPercent}%` }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 bg-black/55"
          style={{ width: `${100 - outPercent}%` }}
          aria-hidden
        />

        <button
          type="button"
          aria-label="Slide section selection"
          disabled={clip.locked}
          onPointerDown={(event) => beginDrag(event, "slide")}
          className="absolute inset-y-0 border-y-2 border-warning bg-warning/25"
          style={{
            left: `${inPercent}%`,
            width: `${Math.max(1, outPercent - inPercent)}%`,
          }}
        />

        <div
          className="pointer-events-none absolute top-0 z-[2] h-full w-0.5 -translate-x-1/2 bg-primary"
          style={{
            left: `${Math.max(inPercent, Math.min(outPercent, playheadPercent))}%`,
          }}
          aria-hidden
        />

        <button
          type="button"
          role="slider"
          aria-label="Section start"
          aria-valuemin={clip.sourceInMs}
          aria-valuemax={selection.endMs - MIN_CLIP_DURATION_MS}
          aria-valuenow={Math.round(selection.startMs)}
          aria-valuetext={formatPreciseTimecode(selection.startMs)}
          disabled={clip.locked}
          data-section-handle="in"
          onPointerDown={(event) => beginDrag(event, "in")}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              nudge("in", event.shiftKey ? -Math.round(fps) : -1);
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              nudge("in", event.shiftKey ? Math.round(fps) : 1);
            }
          }}
          className="absolute top-0 z-[3] h-full -translate-x-1/2 rounded-sm border border-background bg-warning shadow-sm"
          style={{ left: `${inPercent}%`, width: HANDLE_WIDTH_PX }}
        />
        <button
          type="button"
          role="slider"
          aria-label="Section end"
          aria-valuemin={selection.startMs + MIN_CLIP_DURATION_MS}
          aria-valuemax={clip.sourceOutMs}
          aria-valuenow={Math.round(selection.endMs)}
          aria-valuetext={formatPreciseTimecode(selection.endMs)}
          disabled={clip.locked}
          data-section-handle="out"
          onPointerDown={(event) => beginDrag(event, "out")}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              nudge("out", event.shiftKey ? -Math.round(fps) : -1);
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              nudge("out", event.shiftKey ? Math.round(fps) : 1);
            }
          }}
          className="absolute top-0 z-[3] h-full -translate-x-1/2 rounded-sm border border-background bg-warning shadow-sm"
          style={{ left: `${outPercent}%`, width: HANDLE_WIDTH_PX }}
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <InspectorField label="From" htmlFor="section-from">
          <Input
            id="section-from"
            value={startInput}
            onChange={(event) => {
              startDraftRef.current = event.target.value;
              setStartInput(event.target.value);
            }}
            onBlur={() => {
              if (parseTimecodeInput(startDraftRef.current) === null) {
                revertStartDraft();
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitTimecodes();
              }
            }}
            aria-label="Section start timecode"
            className="h-7 font-mono text-xs"
          />
        </InspectorField>
        <InspectorField label="To" htmlFor="section-to">
          <Input
            id="section-to"
            value={endInput}
            onChange={(event) => {
              endDraftRef.current = event.target.value;
              setEndInput(event.target.value);
            }}
            onBlur={() => {
              if (parseTimecodeInput(endDraftRef.current) === null) {
                revertEndDraft();
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitTimecodes();
              }
            }}
            aria-label="Section end timecode"
            className="h-7 font-mono text-xs"
          />
        </InspectorField>
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <Button
          size="sm"
          className="h-9 justify-center gap-1.5"
          disabled={clip.locked}
          aria-label="Keep only this part"
          title={`Keep ${rangeLabel} and remove everything else`}
          onClick={() => applyWithMode("keep")}
        >
          <Scissors className="h-3.5 w-3.5" aria-hidden />
          Keep only this part
        </Button>
        <Button
          size="sm"
          variant="destructive"
          className="h-9 justify-center gap-1.5"
          disabled={clip.locked}
          aria-label="Delete this part"
          title={`Remove ${rangeLabel} when it is at the start or end`}
          onClick={() => applyWithMode("delete")}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
          Delete this part
        </Button>
      </div>
      <p className="text-[10px] text-text-muted">
        Result stays one video. Keep = only the yellow part. Delete = trim that
        part off the start or end (middle cuts are blocked so the clip does not
        split).
      </p>

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-[10px]"
          disabled={clip.locked}
          onClick={() =>
            updateSelection({
              startMs: timelineToSourceMs(clip, state.playheadMs),
              endMs: selectionRef.current.endMs,
            })
          }
        >
          Start at playhead
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-[10px]"
          disabled={clip.locked}
          onClick={() =>
            updateSelection({
              startMs: selectionRef.current.startMs,
              endMs: timelineToSourceMs(clip, state.playheadMs),
            })
          }
        >
          End at playhead
        </Button>
      </div>
    </div>
  );
}
