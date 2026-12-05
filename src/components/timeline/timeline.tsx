"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Minus,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
} from "lucide-react";

import { MediaThumbnail } from "@/components/media/media-thumbnail";
import { Button } from "@/components/ui/button";
import { trimVideoEnd, trimVideoStart } from "@/features/trimming";
import { useEditor } from "@/features/video-editor/editor-store";
import {
  duplicateClip,
  moveClip,
  removeClip,
  removeClips,
  reorderClip,
  resizeClip,
  splitClip,
} from "@/lib/composition/timeline";
import { formatTimecode } from "@/lib/utilities/format";
import type { MediaReference } from "@/types";
import type { CompositionClip, CompositionTrack } from "@/types/composition";

const BASE_PIXELS_PER_SECOND = 50;
const MIN_PIXELS_PER_SECOND = 25;
const MAX_PIXELS_PER_SECOND = 240;

const TRACK_TONE: Record<CompositionClip["type"], string> = {
  video: "bg-primary/20 border-primary/50",
  image: "bg-warning/20 border-warning/40",
  audio: "bg-success/20 border-success/40",
  text: "bg-elevated border-border",
  shape: "bg-primary/15 border-primary/40",
  logo: "bg-accent border-border",
  watermark: "bg-primary/25 border-primary/60",
};

interface DragState {
  clipId: string;
  trackId: string;
  trackKind: CompositionTrack["kind"];
  mode: "move" | "resize" | "trim-start";
  initialStartMs: number;
  initialDurationMs: number;
  deltaMs: number;
}

export function Timeline({ mediaItems = [] }: { mediaItems?: MediaReference[] }) {
  const { state, dispatch, updateComposition } = useEditor();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const mediaById = useMemo(
    () => new Map(mediaItems.map((item) => [item.id, item])),
    [mediaItems],
  );
  const pixelsPerSecond = Math.max(
    MIN_PIXELS_PER_SECOND,
    Math.min(MAX_PIXELS_PER_SECOND, BASE_PIXELS_PER_SECOND * state.timelineZoom),
  );
  const durationSeconds = state.durationMs / 1000;
  const contentWidth = Math.max(durationSeconds * pixelsPerSecond + 240, 720);
  const playheadLeft = (state.playheadMs / 1000) * pixelsPerSecond;
  const composition = state.composition;

  const setPlayheadFromClientX = useCallback(
    (clientX: number) => {
      const element = scrollRef.current;
      if (!element) {
        return;
      }
      const rect = element.getBoundingClientRect();
      const x = clientX - rect.left + element.scrollLeft - 144;
      dispatch({ type: "SET_PLAYHEAD", playheadMs: Math.max(0, (x / pixelsPerSecond) * 1000) });
    },
    [dispatch, pixelsPerSecond],
  );

  const handleRulerPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setPlayheadFromClientX(event.clientX);
    const handleMove = (moveEvent: PointerEvent) => setPlayheadFromClientX(moveEvent.clientX);
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const tickStepSeconds = durationSeconds > 120 ? 30 : durationSeconds > 60 ? 10 : 5;
  const ticks: number[] = [];
  for (let second = 0; second <= Math.max(durationSeconds, 10); second += tickStepSeconds) {
    ticks.push(second);
  }

  const selected = state.composition.tracks
    .flatMap((track) => track.clips)
    .find((clip) => clip.id === state.selectedClipId) ?? null;
  const selectedCount = state.selectedClipIds.length;

  const beginClipDrag = (
    event: React.PointerEvent<HTMLElement>,
    clip: CompositionClip,
    track: CompositionTrack,
    mode: "move" | "resize" | "trim-start",
  ) => {
    if (track.locked || ("locked" in clip && clip.locked)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const additive = mode === "move" && (event.shiftKey || event.metaKey || event.ctrlKey);
    dispatch({ type: "SELECT_CLIP", trackId: track.id, clipId: clip.id, additive });
    const startX = event.clientX;
    const base: DragState = {
      clipId: clip.id,
      trackId: track.id,
      trackKind: track.kind,
      mode,
      initialStartMs: clip.startMs,
      initialDurationMs: clip.durationMs,
      deltaMs: 0,
    };
    setDrag(base);

    const handleMove = (moveEvent: PointerEvent) => {
      const deltaMs = ((moveEvent.clientX - startX) / pixelsPerSecond) * 1000;
      setDrag({ ...base, deltaMs });
    };
    const handleUp = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      const deltaMs = ((upEvent.clientX - startX) / pixelsPerSecond) * 1000;
      setDrag(null);
      updateComposition((current) => {
        if (mode === "trim-start" && clip.type === "video") {
          return trimVideoStart(
            current,
            clip.id,
            clip.sourceInMs + deltaMs * clip.playbackSpeed,
            { anchorEnd: true },
          );
        }
        if (mode === "resize") {
          if (clip.type === "video") {
            return trimVideoEnd(
              current,
              clip.id,
              clip.sourceOutMs + deltaMs * clip.playbackSpeed,
            );
          }
          return resizeClip(current, clip.id, clip.durationMs + deltaMs, {
            ripple: track.kind === "image",
          });
        }
        if (track.kind === "image" || track.kind === "video") {
          const trackState = current.tracks.find((item) => item.id === track.id);
          if (!trackState) return current;
          const sorted = [...trackState.clips].sort((a, b) => a.startMs - b.startMs);
          const center = clip.startMs + deltaMs + clip.durationMs / 2;
          const target = sorted.filter(
            (item) => item.id !== clip.id && item.startMs + item.durationMs / 2 < center,
          ).length;
          return reorderClip(current, clip.id, target);
        }
        return moveClip(current, clip.id, clip.startMs + deltaMs);
      });
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const splitSelected = () => {
    if (!selected) return;
    const outcome = splitClip(composition, selected.id, state.playheadMs);
    if (outcome.secondClipId) {
      updateComposition(() => outcome.composition);
      dispatch({ type: "SET_PLAYHEAD", playheadMs: state.playheadMs });
    }
  };

  return (
    <section
      aria-label="Timeline"
      className="flex h-[var(--timeline-height)] shrink-0 flex-col border-t border-border bg-sidebar"
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Timeline
          </span>
          <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-text-muted">
            {formatTimecode(state.durationMs)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            disabled={!selected}
            onClick={splitSelected}
            aria-label="Split selected clip at playhead"
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden /> Split
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            disabled={!selected}
            onClick={() => {
              if (!selected) return;
              const outcome = duplicateClip(composition, selected.id);
              updateComposition(() => outcome.composition);
              if (outcome.clip) {
                dispatch({
                  type: "SELECT_CLIP",
                  trackId: outcome.clip.trackId,
                  clipId: outcome.clip.id,
                });
              }
            }}
            aria-label="Duplicate selected clip"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            disabled={selectedCount === 0}
            onClick={() => {
              if (selectedCount === 0) return;
              updateComposition((current) =>
                selectedCount > 1
                  ? removeClips(current, state.selectedClipIds)
                  : selected
                    ? removeClip(current, selected.id)
                    : current,
              );
              dispatch({ type: "CLEAR_CLIP_SELECTION" });
            }}
            aria-label="Delete selected clip"
            title="Delete (Del / Backspace)"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
            {selectedCount > 1 ? ` (${selectedCount})` : ""}
          </Button>
          <span className="mx-1 h-4 w-px bg-border" />
          <span className="mr-1 font-mono text-xs text-text-secondary">
            {formatTimecode(state.playheadMs)} / {formatTimecode(state.durationMs)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => dispatch({ type: "SET_ZOOM", zoom: state.timelineZoom - 0.25 })}
            aria-label="Zoom out timeline"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <span className="w-10 text-center font-mono text-[11px] text-text-muted">
            {Math.round(state.timelineZoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => dispatch({ type: "SET_ZOOM", zoom: state.timelineZoom + 0.25 })}
            aria-label="Zoom in timeline"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => dispatch({ type: "SET_ZOOM", zoom: 1 })}
            aria-label="Reset timeline zoom"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="scrollbar-thin relative flex-1 overflow-auto">
        <div style={{ width: contentWidth + 144 }} className="relative min-w-full">
          <div
            role="slider"
            aria-label="Timeline playhead"
            aria-valuemin={0}
            aria-valuemax={state.durationMs}
            aria-valuenow={Math.round(state.playheadMs)}
            tabIndex={0}
            className="sticky top-0 z-[var(--z-sticky)] flex h-7 cursor-pointer select-none items-end border-b border-border bg-surface-1 pl-36"
            onPointerDown={handleRulerPointerDown}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                dispatch({ type: "SET_PLAYHEAD", playheadMs: state.playheadMs + 500 });
              } else if (event.key === "ArrowLeft") {
                dispatch({ type: "SET_PLAYHEAD", playheadMs: state.playheadMs - 500 });
              }
            }}
          >
            {ticks.map((second) => (
              <div
                key={second}
                className="absolute bottom-0 flex flex-col items-start"
                style={{ left: 144 + second * pixelsPerSecond }}
              >
                <span className="pl-1 text-[10px] text-text-muted">{formatTimecode(second * 1000)}</span>
                <span className="h-2 w-px bg-border" />
              </div>
            ))}
          </div>

          <div className="relative">
            {composition.tracks.map((track) => {
              const trackSelected = state.selectedTrackId === track.id;
              return (
                <div
                  key={track.id}
                  className={
                    "group flex h-12 items-center border-b border-border/70" +
                    (trackSelected ? " bg-surface-1/60" : "")
                  }
                >
                  <div className="sticky left-0 z-[var(--z-sticky)] flex h-full w-36 shrink-0 items-center justify-between border-r border-border bg-sidebar px-2">
                    <button
                      type="button"
                      onClick={() => dispatch({ type: "SELECT_TRACK", trackId: track.id })}
                      className={
                        "truncate text-left text-[11px] font-medium " +
                        (trackSelected ? "text-primary" : "text-text-secondary")
                      }
                      aria-pressed={trackSelected}
                    >
                      {track.name}
                    </button>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateComposition((current) => ({
                            ...current,
                            tracks: current.tracks.map((item) =>
                              item.id === track.id ? { ...item, visible: !item.visible } : item,
                            ),
                          }))
                        }
                        aria-label={`${track.visible ? "Hide" : "Show"} ${track.name} track`}
                        aria-pressed={!track.visible}
                        className="rounded p-0.5 text-text-muted hover:text-foreground"
                      >
                        {track.visible ? (
                          <Eye className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateComposition((current) => ({
                            ...current,
                            tracks: current.tracks.map((item) =>
                              item.id === track.id ? { ...item, locked: !item.locked } : item,
                            ),
                          }))
                        }
                        aria-label={`${track.locked ? "Unlock" : "Lock"} ${track.name} track`}
                        aria-pressed={track.locked}
                        className="rounded p-0.5 text-text-muted hover:text-foreground"
                      >
                        {track.locked ? (
                          <Lock className="h-3.5 w-3.5" aria-hidden />
                        ) : (
                          <LockOpen className="h-3.5 w-3.5" aria-hidden />
                        )}
                      </button>
                    </div>
                  </div>

                  <div
                    className="relative h-full flex-1"
                    style={{ opacity: track.visible ? 1 : 0.4 }}
                    onClick={() => dispatch({ type: "SELECT_TRACK", trackId: track.id })}
                  >
                    {track.clips.map((clip) => {
                      const selectedClip = state.selectedClipIds.includes(clip.id);
                      const dragging = drag?.clipId === clip.id;
                      const leftMs =
                        clip.startMs +
                        (dragging && drag?.mode === "move"
                          ? drag.deltaMs
                          : dragging && drag?.mode === "trim-start"
                            ? drag.deltaMs
                            : 0);
                      const widthMs = Math.max(
                        250,
                        clip.durationMs +
                          (dragging && drag?.mode === "resize"
                            ? drag?.deltaMs ?? 0
                            : dragging && drag?.mode === "trim-start"
                              ? -(drag?.deltaMs ?? 0)
                              : 0),
                      );
                      const hasBadge =
                        (clip.type === "image" &&
                          (clip.animation.preset !== "none" || clip.transition.type !== "none")) ||
                        (clip.type === "audio" && (clip.fadeInMs > 0 || clip.fadeOutMs > 0)) ||
                        (clip.type === "watermark" && clip.visible) ||
                        clip.type === "video";
                      const disabled = track.locked || clip.locked;
                      const mediaRef =
                        "mediaId" in clip && clip.mediaId
                          ? mediaById.get(clip.mediaId)
                          : undefined;

                      return (
                        <button
                          key={clip.id}
                          type="button"
                          aria-label={clip.label}
                          onPointerDown={(event) => beginClipDrag(event, clip, track, "move")}
                          onClick={(event) => {
                            event.stopPropagation();
                            dispatch({
                              type: "SELECT_CLIP",
                              trackId: track.id,
                              clipId: clip.id,
                              additive: event.shiftKey || event.metaKey || event.ctrlKey,
                            });
                          }}
                          aria-pressed={selectedClip}
                          disabled={disabled}
                          className={
                            "absolute top-2 flex h-8 items-center gap-1.5 overflow-hidden rounded border px-2 text-left text-[11px] text-foreground transition-shadow " +
                            TRACK_TONE[clip.type] +
                            (selectedClip
                              ? " ring-2 ring-primary ring-offset-1 ring-offset-background"
                              : "") +
                            (disabled
                              ? " cursor-not-allowed opacity-60"
                              : " cursor-grab active:cursor-grabbing")
                          }
                          style={{
                            left: (Math.max(0, leftMs) / 1000) * pixelsPerSecond,
                            width: Math.max((widthMs / 1000) * pixelsPerSecond, 28),
                          }}
                          title={
                            clip.type === "video"
                              ? `${clip.label} · ${formatTimecode(clip.durationMs)} (in ${formatTimecode(clip.sourceInMs)} – out ${formatTimecode(clip.sourceOutMs)})`
                              : `${clip.label} · ${formatTimecode(clip.durationMs)}`
                          }
                        >
                          {!disabled && selectedClip && clip.type === "video" ? (
                            <span
                              role="separator"
                              aria-label={`Trim start of ${clip.label}`}
                              onPointerDown={(event) =>
                                beginClipDrag(event, clip, track, "trim-start")
                              }
                              className="absolute left-0 top-0 h-full w-2 cursor-ew-resize bg-primary/40"
                            />
                          ) : null}
                          {mediaRef?.thumbnailPath && clip.type === "video" ? (
                            <span className="h-5 w-7 shrink-0 overflow-hidden rounded-sm border border-border/50">
                              <MediaThumbnail
                                path={mediaRef.thumbnailPath}
                                kind="video"
                                alt=""
                              />
                            </span>
                          ) : hasBadge ? (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                              aria-hidden
                            />
                          ) : null}
                          <span className="pointer-events-none truncate">{clip.label}</span>
                          <span className="pointer-events-none ml-auto shrink-0 font-mono text-[9px] text-text-muted">
                            {formatTimecode(clip.durationMs)}
                          </span>
                          {!disabled && selectedClip ? (
                            <span
                              role="separator"
                              aria-label={
                                clip.type === "video"
                                  ? `Trim end of ${clip.label}`
                                  : `Resize ${clip.label}`
                              }
                              onPointerDown={(event) =>
                                beginClipDrag(event, clip, track, "resize")
                              }
                              className="absolute right-0 top-0 h-full w-2 cursor-ew-resize bg-primary/40"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div
              className="pointer-events-none absolute top-0 z-[var(--z-sticky)] w-px bg-primary"
              style={{ left: 144 + playheadLeft, height: "100%" }}
              aria-hidden
            >
              <span className="absolute -left-1 top-0 h-2 w-2 rounded-full bg-primary" />
            </div>

            {state.durationMs === 0 ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center pl-36 text-xs text-text-muted">
                Timeline is empty. Import video, images or audio in the media library and add them to the timeline.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
