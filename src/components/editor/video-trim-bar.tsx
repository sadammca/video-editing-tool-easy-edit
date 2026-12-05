"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { MediaThumbnail } from "@/components/media/media-thumbnail";
import { Button } from "@/components/ui/button";
import {
  clampTrimRange,
  pixelToSourceMs,
  slideTrimRange,
  sourceMsToPercent,
} from "@/features/trimming/trim-bar-math";
import { trimVideoEnd, trimVideoStart } from "@/features/trimming/trim-operations";
import { useEditor } from "@/features/video-editor/editor-store";
import { useMediaPreviewUrls } from "@/hooks/use-media-preview-urls";
import { MIN_CLIP_DURATION_MS } from "@/lib/composition/defaults";
import {
  formatPreciseTimecode,
  frameDurationMs,
  sourceToTimelineMs,
  timelineToSourceMs,
} from "@/lib/composition/time";
import type { MediaReference } from "@/types";
import type { VideoClip } from "@/types/composition";

const THUMB_COUNT = 8;
const HANDLE_WIDTH_PX = 12;

type DragMode = "in" | "out" | "slide" | "playhead";

interface DragState {
  mode: DragMode;
  pointerId: number;
  barLeft: number;
  barWidth: number;
  startClientX: number;
  startInMs: number;
  startOutMs: number;
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    video.addEventListener("seeked", onSeeked);
    video.currentTime = Math.max(0, timeSec);
  });
}

export function TrimThumbnailStrip({
  media,
  sourceDurationMs,
}: {
  media: MediaReference | null;
  sourceDurationMs: number;
}) {
  const mediaItems = useMemo(() => (media ? [media] : []), [media]);
  const neededIds = useMemo(() => (media ? [media.id] : []), [media]);
  const preview = useMediaPreviewUrls(mediaItems, neededIds);
  const url = media ? (preview.urls[media.id] ?? null) : null;
  const [frames, setFrames] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!url || sourceDurationMs <= 0) {
      return;
    }

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;

    const capture = async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          video.onloadeddata = () => resolve();
          video.onerror = () => reject(new Error("decode"));
        });
        if (cancelled) return;
        const canvas = document.createElement("canvas");
        const width = Math.max(40, Math.round(video.videoWidth / 8) || 80);
        const height = Math.max(24, Math.round(video.videoHeight / 8) || 45);
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          if (!cancelled) setFailed(true);
          return;
        }
        const durationSec = Math.max(0.1, (video.duration || sourceDurationMs / 1000) - 0.05);
        const next: string[] = [];
        for (let i = 0; i < THUMB_COUNT; i += 1) {
          const t = (i / Math.max(1, THUMB_COUNT - 1)) * durationSec;
          await seekVideo(video, t);
          if (cancelled) return;
          ctx.drawImage(video, 0, 0, width, height);
          next.push(canvas.toDataURL("image/jpeg", 0.6));
        }
        if (!cancelled) {
          setFailed(false);
          setFrames(next);
        }
      } catch {
        if (!cancelled) {
          setFrames([]);
          setFailed(true);
        }
      }
    };

    void capture();
    return () => {
      cancelled = true;
      video.src = "";
      video.load();
    };
  }, [sourceDurationMs, url]);

  if (frames.length > 0) {
    return (
      <div className="absolute inset-0 flex overflow-hidden" aria-hidden>
        {frames.map((src, index) => (
          // eslint-disable-next-line @next/next/no-img-element -- canvas frame captures, not Next Image candidates
          <img
            key={`${index}-${src.slice(-12)}`}
            src={src}
            alt=""
            className="h-full flex-1 object-cover"
            draggable={false}
          />
        ))}
      </div>
    );
  }

  if (!failed && media?.thumbnailPath) {
    return (
      <div className="absolute inset-0 overflow-hidden" aria-hidden>
        <MediaThumbnail path={media.thumbnailPath} kind="video" alt="" />
      </div>
    );
  }

  return (
    <div
      className="absolute inset-0 bg-[linear-gradient(90deg,var(--color-surface-2)_25%,var(--color-surface-1)_50%,var(--color-surface-2)_75%)]"
      aria-hidden
    />
  );
}

export function VideoTrimBar({
  clip,
  media,
  fps,
}: {
  clip: VideoClip;
  media: MediaReference | null;
  fps: number;
}) {
  const { state, dispatch, updateComposition } = useEditor();
  const barRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const clipRef = useRef(clip);
  const sourceDurationRef = useRef(0);
  const applyRef = useRef<(nextIn: number, nextOut: number, previewMs: number) => void>(
    () => undefined,
  );
  const [dragging, setDragging] = useState(false);

  const sourceDurationMs = Math.max(
    clip.sourceOutMs,
    clip.sourceDurationMs ?? clip.sourceOutMs,
    MIN_CLIP_DURATION_MS,
  );

  const inPercent = sourceMsToPercent(clip.sourceInMs, sourceDurationMs);
  const outPercent = sourceMsToPercent(clip.sourceOutMs, sourceDurationMs);
  const playheadSourceMs = timelineToSourceMs(clip, state.playheadMs);
  const playheadPercent = sourceMsToPercent(playheadSourceMs, sourceDurationMs);
  const keptMs = Math.max(0, clip.sourceOutMs - clip.sourceInMs);

  useEffect(() => {
    clipRef.current = clip;
    sourceDurationRef.current = sourceDurationMs;
    applyRef.current = (nextIn: number, nextOut: number, previewMs: number) => {
      const active = clipRef.current;
      const duration = sourceDurationRef.current;
      const clamped = clampTrimRange(
        nextIn,
        nextOut,
        duration,
        fps,
        active.playbackSpeed,
      );
      updateComposition((current) => {
        let next = trimVideoStart(current, active.id, clamped.sourceInMs);
        next = trimVideoEnd(next, active.id, clamped.sourceOutMs);
        return next;
      }, `trim-bar-${active.id}`);
      dispatch({
        type: "SET_PLAYHEAD",
        playheadMs: sourceToTimelineMs(
          {
            ...active,
            sourceInMs: clamped.sourceInMs,
            sourceOutMs: clamped.sourceOutMs,
            durationMs: Math.max(
              MIN_CLIP_DURATION_MS,
              Math.round((clamped.sourceOutMs - clamped.sourceInMs) / active.playbackSpeed),
            ),
          },
          previewMs,
        ),
      });
    };
  }, [clip, dispatch, fps, sourceDurationMs, updateComposition]);

  const beginDrag = (event: React.PointerEvent<HTMLElement>, mode: DragMode) => {
    if (event.button !== 0 || clip.locked) {
      return;
    }
    const bar = barRef.current;
    if (!bar) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = bar.getBoundingClientRect();
    const drag: DragState = {
      mode,
      pointerId: event.pointerId,
      barLeft: rect.left,
      barWidth: Math.max(1, rect.width),
      startClientX: event.clientX,
      startInMs: clip.sourceInMs,
      startOutMs: clip.sourceOutMs,
    };
    dragRef.current = drag;
    setDragging(true);

    const applyFromClientX = (clientX: number) => {
      const duration = sourceDurationRef.current;
      const atMs = pixelToSourceMs(clientX, drag.barLeft, drag.barWidth, duration);
      if (drag.mode === "in") {
        applyRef.current(atMs, drag.startOutMs, atMs);
        return;
      }
      if (drag.mode === "out") {
        applyRef.current(drag.startInMs, atMs, atMs);
        return;
      }
      if (drag.mode === "playhead") {
        const active = clipRef.current;
        const clamped = Math.max(active.sourceInMs, Math.min(active.sourceOutMs, atMs));
        dispatch({
          type: "SET_PLAYHEAD",
          playheadMs: sourceToTimelineMs(active, clamped),
        });
        return;
      }
      const startMs = pixelToSourceMs(
        drag.startClientX,
        drag.barLeft,
        drag.barWidth,
        duration,
      );
      const slid = slideTrimRange(
        drag.startInMs,
        drag.startOutMs,
        atMs - startMs,
        duration,
        fps,
        clipRef.current.playbackSpeed,
      );
      applyRef.current(slid.sourceInMs, slid.sourceOutMs, slid.sourceInMs);
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (dragRef.current?.pointerId !== moveEvent.pointerId) {
        return;
      }
      applyFromClientX(moveEvent.clientX);
    };

    const onUp = (upEvent: PointerEvent) => {
      if (dragRef.current?.pointerId !== upEvent.pointerId) {
        return;
      }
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

  const nudgeHandle = (edge: "in" | "out", deltaFrames: number) => {
    const step = frameDurationMs(fps) * deltaFrames;
    if (edge === "in") {
      applyRef.current(clip.sourceInMs + step, clip.sourceOutMs, clip.sourceInMs + step);
    } else {
      applyRef.current(clip.sourceInMs, clip.sourceOutMs + step, clip.sourceOutMs + step);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[10px] text-text-muted">
        <span className="font-mono">{formatPreciseTimecode(clip.sourceInMs)}</span>
        <span className="font-medium text-text-secondary">
          Kept {formatPreciseTimecode(keptMs)}
        </span>
        <span className="font-mono">{formatPreciseTimecode(clip.sourceOutMs)}</span>
      </div>

      <div
        ref={barRef}
        role="group"
        aria-label="Visual trim bar"
        data-trim-bar
        className={
          "relative h-14 touch-none select-none overflow-hidden rounded-md border border-border bg-surface-2 " +
          (dragging ? "cursor-grabbing" : "cursor-default")
        }
      >
        <TrimThumbnailStrip media={media} sourceDurationMs={sourceDurationMs} />

        {/* Dimmed cut-away regions */}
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

        {/* Kept range (slide) */}
        <button
          type="button"
          aria-label="Slide kept range"
          disabled={clip.locked}
          onPointerDown={(event) => beginDrag(event, "slide")}
          className="absolute inset-y-0 border-y-2 border-primary/80 bg-primary/10"
          style={{
            left: `${inPercent}%`,
            width: `${Math.max(1, outPercent - inPercent)}%`,
          }}
        />

        {/* Playhead marker */}
        <button
          type="button"
          aria-label="Trim playhead"
          disabled={clip.locked}
          onPointerDown={(event) => beginDrag(event, "playhead")}
          className="absolute top-0 z-[2] h-full w-0.5 -translate-x-1/2 bg-warning"
          style={{
            left: `${Math.max(inPercent, Math.min(outPercent, playheadPercent))}%`,
          }}
        >
          <span className="absolute -top-0.5 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-warning" />
        </button>

        {/* Start handle */}
        <button
          type="button"
          role="slider"
          aria-label="Trim start"
          aria-valuemin={0}
          aria-valuemax={Math.max(0, clip.sourceOutMs - MIN_CLIP_DURATION_MS)}
          aria-valuenow={Math.round(clip.sourceInMs)}
          aria-valuetext={formatPreciseTimecode(clip.sourceInMs)}
          disabled={clip.locked}
          onPointerDown={(event) => beginDrag(event, "in")}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              nudgeHandle("in", event.shiftKey ? -Math.round(fps) : -1);
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              nudgeHandle("in", event.shiftKey ? Math.round(fps) : 1);
            }
          }}
          className="absolute top-0 z-[3] h-full -translate-x-1/2 rounded-sm border border-primary-foreground bg-primary shadow-sm"
          style={{ left: `${inPercent}%`, width: HANDLE_WIDTH_PX }}
          data-trim-handle="in"
        />

        {/* End handle */}
        <button
          type="button"
          role="slider"
          aria-label="Trim end"
          aria-valuemin={clip.sourceInMs + MIN_CLIP_DURATION_MS}
          aria-valuemax={sourceDurationMs}
          aria-valuenow={Math.round(clip.sourceOutMs)}
          aria-valuetext={formatPreciseTimecode(clip.sourceOutMs)}
          disabled={clip.locked}
          onPointerDown={(event) => beginDrag(event, "out")}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              nudgeHandle("out", event.shiftKey ? -Math.round(fps) : -1);
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              nudgeHandle("out", event.shiftKey ? Math.round(fps) : 1);
            }
          }}
          className="absolute top-0 z-[3] h-full -translate-x-1/2 rounded-sm border border-primary-foreground bg-primary shadow-sm"
          style={{ left: `${outPercent}%`, width: HANDLE_WIDTH_PX }}
          data-trim-handle="out"
        />
      </div>

      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-[10px]"
          disabled={clip.locked}
          onClick={() =>
            updateComposition((next) =>
              trimVideoStart(next, clip.id, timelineToSourceMs(clip, state.playheadMs)),
            )
          }
        >
          Set start to playhead
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2 text-[10px]"
          disabled={clip.locked}
          onClick={() =>
            updateComposition((next) =>
              trimVideoEnd(next, clip.id, timelineToSourceMs(clip, state.playheadMs)),
            )
          }
        >
          Set end to playhead
        </Button>
      </div>
    </div>
  );
}
