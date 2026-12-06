"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  BadgeCheck,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Minus,
  Music2,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  Shapes,
  Stamp,
  Trash2,
  Type,
  Undo2,
  Video,
  type LucideIcon,
} from "lucide-react";

import { TRANSITION_DRAG_MIME } from "@/components/editor/motion-inspector";
import { MediaThumbnail } from "@/components/media/media-thumbnail";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { trimVideoEnd, trimVideoStart } from "@/features/trimming";
import {
  editorConstants,
  useEditor,
} from "@/features/video-editor/editor-store";
import { hasMotion } from "@/lib/composition/motion";
import { applyTransitionType } from "@/lib/composition/motion-edit";
import {
  isInstantTransition,
  listTransitionBoundaries,
  transitionLabel,
} from "@/lib/composition/transitions";
import {
  MAX_TRACKS_PER_KIND,
  tracksOfKind,
} from "@/lib/composition/defaults";
import {
  ADDABLE_TRACK_KINDS,
  addTrack,
  duplicateClip,
  moveClip,
  removeClip,
  removeClips,
  removeTrack,
  reorderClip,
  reorderTracks,
  resizeClip,
  splitClip,
} from "@/lib/composition/timeline";
import { formatFrameTimecode } from "@/lib/composition/time";
import {
  TIMELINE_LABEL_WIDTH_MOBILE_PX,
  TIMELINE_LABEL_WIDTH_PX,
} from "@/lib/timeline/constants";
import { followPlayheadScrollLeft, playheadKeyToAction } from "@/lib/timeline/playhead";
import { buildRulerTicks } from "@/lib/timeline/ruler-ticks";
import { buildTrackBadgeMap } from "@/lib/timeline/track-badge";
import { formatTimecode } from "@/lib/utilities/format";
import { cn } from "@/lib/utils";
import { useIsDesktopEditor } from "@/hooks/use-media-query";
import type { MediaReference } from "@/types";
import type {
  CompositionClip,
  CompositionTrack,
  TransitionType,
} from "@/types/composition";

import { PlayheadHandle, PlayheadLine } from "./playhead";
import { usePlayheadScrub } from "./use-playhead-scrub";

const BASE_PIXELS_PER_SECOND = 50;
const MIN_PIXELS_PER_SECOND = 25;
const MAX_PIXELS_PER_SECOND = 240;
const NUDGE_MS = 100;
const SHIFT_NUDGE_MS = 1000;

const TRACK_TONE: Record<CompositionClip["type"], string> = {
  video: "bg-warning/25 border-warning/50",
  image: "bg-primary/20 border-primary/40",
  audio: "bg-success/25 border-success/50",
  text: "bg-primary/30 border-primary/60",
  shape: "bg-elevated border-border",
  logo: "bg-accent border-border",
  watermark: "bg-primary/15 border-primary/50",
};

const TRACK_ICONS: Record<CompositionTrack["kind"], LucideIcon> = {
  image: ImageIcon,
  audio: Music2,
  text: Type,
  shape: Shapes,
  logo: BadgeCheck,
  watermark: Stamp,
  video: Video,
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
  const { state, dispatch, updateComposition, canUndo, canRedo, undo, redo } =
    useEditor();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const isDesktop = useIsDesktopEditor();
  const labelWidthPx = isDesktop ? TIMELINE_LABEL_WIDTH_PX : TIMELINE_LABEL_WIDTH_MOBILE_PX;
  const mediaById = useMemo(
    () => new Map(mediaItems.map((item) => [item.id, item])),
    [mediaItems],
  );
  const trackBadges = useMemo(
    () => buildTrackBadgeMap(state.composition),
    [state.composition],
  );
  const deleteOptions = { ripple: state.rippleDeleteEnabled };
  const pixelsPerSecond = Math.max(
    MIN_PIXELS_PER_SECOND,
    Math.min(MAX_PIXELS_PER_SECOND, BASE_PIXELS_PER_SECOND * state.timelineZoom),
  );
  const durationSeconds = state.durationMs / 1000;
  const contentWidth = Math.max(durationSeconds * pixelsPerSecond + 240, 720);
  const playheadLeft = (state.playheadMs / 1000) * pixelsPerSecond;
  const composition = state.composition;
  // Higher `order` paints above in preview/export — show those rows first (top).
  const displayTracks = useMemo(
    () =>
      [...composition.tracks].sort(
        (a, b) => b.order - a.order || a.id.localeCompare(b.id),
      ),
    [composition.tracks],
  );

  const canAddVideo =
    tracksOfKind(composition, "video").length < MAX_TRACKS_PER_KIND;
  const canAddAudio =
    tracksOfKind(composition, "audio").length < MAX_TRACKS_PER_KIND;
  const selectedTrack = composition.tracks.find((track) => track.id === state.selectedTrackId) ?? null;
  const canRemoveSelectedTrack =
    selectedTrack != null &&
    (ADDABLE_TRACK_KINDS as readonly string[]).includes(selectedTrack.kind) &&
    selectedTrack.clips.length === 0 &&
    tracksOfKind(composition, selectedTrack.kind).length > 1;

  const fps = state.composition.settings.frameRate;
  const { dragging: scrubbing, bind: scrubBind, seekToClientX } = usePlayheadScrub({
    scrollRef,
    pixelsPerSecond,
    fps,
    durationMs: state.durationMs,
    playheadMs: state.playheadMs,
    labelWidthPx,
    dispatch,
  });
  // Animate seeks, but never while dragging (no lag) or during playback.
  const smoothSeek = !scrubbing && !state.isPlaying;
  const playheadX = labelWidthPx + playheadLeft;
  const playheadTimecode = formatFrameTimecode(state.playheadMs, fps);
  // Set when a press started on empty track space, so a click that merely
  // ends there after a clip drag does not seek.
  const emptyPressRef = useRef(false);

  // Keep the playhead in view during playback, keyboard stepping, zooming and
  // seeks from elsewhere. Scrubbing handles its own auto-scroll.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element || scrubbing) {
      return;
    }
    const next = followPlayheadScrollLeft({
      playheadX: playheadLeft,
      labelWidthPx,
      scrollLeft: element.scrollLeft,
      clientWidth: element.clientWidth,
      maxScrollLeft: element.scrollWidth - element.clientWidth,
    });
    if (next !== null) {
      element.scrollLeft = next;
    }
  }, [playheadLeft, scrubbing, labelWidthPx]);

  const ticks = useMemo(
    () => buildRulerTicks(durationSeconds, pixelsPerSecond),
    [durationSeconds, pixelsPerSecond],
  );

  const rulerTicks = useMemo(
    () =>
      ticks.map((tick) => (
        <div
          key={`${tick.major ? "m" : "i"}-${tick.second}`}
          className="absolute bottom-0 flex flex-col items-start"
          style={{ left: labelWidthPx + tick.second * pixelsPerSecond }}
        >
          {tick.major ? (
            <span className="pl-1 text-[10px] text-text-muted">
              {Number.isInteger(tick.second)
                ? formatTimecode(tick.second * 1000)
                : formatFrameTimecode(tick.second * 1000, fps)}
            </span>
          ) : null}
          <span className={cn("w-px bg-border", tick.major ? "h-2" : "h-1.5 opacity-60")} />
        </div>
      )),
    [fps, labelWidthPx, pixelsPerSecond, ticks],
  );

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
    emptyPressRef.current = false;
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
          return resizeClip(current, clip.id, clip.durationMs + deltaMs);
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

  const beginTrackReorder = (trackId: string, event: ReactPointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startY = event.clientY;
    const ordered = displayTracks.map((track) => track.id);
    const fromIndex = ordered.indexOf(trackId);
    if (fromIndex < 0) return;
    let lastIndex = fromIndex;
    const rowHeight = 40;

    const handleMove = (moveEvent: PointerEvent) => {
      const deltaRows = Math.round((moveEvent.clientY - startY) / rowHeight);
      const nextIndex = Math.max(0, Math.min(ordered.length - 1, fromIndex + deltaRows));
      if (nextIndex === lastIndex) return;
      lastIndex = nextIndex;
      const next = [...ordered];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(nextIndex, 0, moved!);
      // displayTracks is highest-order first; invert back to ascending order ids.
      updateComposition((current) => reorderTracks(current, [...next].reverse()));
    };
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const nudgeSelected = (deltaMs: number, mode: "move" | "trim-start" | "resize") => {
    if (!selected) return;
    const track = composition.tracks.find((item) => item.id === selected.trackId);
    if (!track || track.locked || selected.locked) return;
    updateComposition((current) => {
      if (mode === "trim-start" && selected.type === "video") {
        return trimVideoStart(
          current,
          selected.id,
          selected.sourceInMs + deltaMs * selected.playbackSpeed,
          { anchorEnd: true },
        );
      }
      if (mode === "resize") {
        if (selected.type === "video") {
          return trimVideoEnd(
            current,
            selected.id,
            selected.sourceOutMs + deltaMs * selected.playbackSpeed,
          );
        }
        return resizeClip(current, selected.id, selected.durationMs + deltaMs);
      }
      return moveClip(current, selected.id, selected.startMs + deltaMs);
    });
  };

  return (
    <section
      aria-label="Timeline"
      className="flex h-[var(--timeline-height)] shrink-0 flex-col border-t border-border bg-sidebar"
    >
      <div
        className={cn(
          "shrink-0 border-b border-border px-2 sm:px-3",
          isDesktop
            ? "flex h-10 items-center justify-between gap-2"
            : "flex flex-col gap-1 py-1.5",
        )}
        data-timeline-chrome
      >
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
              Timeline
            </span>
            {/* Playhead timecode already lives in the preview transport on phones. */}
            <span
              className="hidden rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-primary md:inline"
              title="Playhead position (minutes:seconds:frames)"
              data-timeline-timecode
            >
              {playheadTimecode}
            </span>
            <span
              className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-text-muted"
              data-timeline-duration
            >
              {formatTimecode(state.durationMs)}
            </span>
          </div>
          {!isDesktop ? (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => dispatch({ type: "SET_ZOOM", zoom: state.timelineZoom - 0.25 })}
                aria-label="Zoom out timeline"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden />
              </Button>
              <span className="w-9 text-center font-mono text-[10px] text-text-muted">
                {Math.round(state.timelineZoom * 100)}%
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => dispatch({ type: "SET_ZOOM", zoom: state.timelineZoom + 0.25 })}
                aria-label="Zoom in timeline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </div>
          ) : null}
        </div>
        <div
          className={cn(
            "flex items-center gap-1",
            !isDesktop && "justify-between border-t border-border/60 pt-1",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1">
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              disabled={!canUndo}
              onClick={undo}
              aria-label="Undo"
              title="Undo (Ctrl/Cmd+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden lg:inline">Undo</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              disabled={!canRedo}
              onClick={redo}
              aria-label="Redo"
              title="Redo (Ctrl/Cmd+Shift+Z)"
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden lg:inline">Redo</span>
            </Button>
            <span className="mx-0.5 hidden h-4 w-px bg-border sm:block" />
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              disabled={!selected}
              onClick={splitSelected}
              aria-label="Split selected clip at playhead"
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Split</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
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
              <Copy className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Duplicate</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              disabled={selectedCount === 0}
              onClick={() => {
                if (selectedCount === 0) return;
                updateComposition((current) =>
                  selectedCount > 1
                    ? removeClips(current, state.selectedClipIds, deleteOptions)
                    : selected
                      ? removeClip(current, selected.id, deleteOptions)
                      : current,
                );
                dispatch({ type: "CLEAR_CLIP_SELECTION" });
              }}
              aria-label="Delete selected clip"
              title="Delete (Del / Backspace)"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">
                Delete{selectedCount > 1 ? ` (${selectedCount})` : ""}
              </span>
            </Button>
            <Button
              size="sm"
              variant={state.rippleDeleteEnabled ? "secondary" : "ghost"}
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              onClick={() =>
                dispatch({
                  type: "SET_RIPPLE_DELETE",
                  enabled: !state.rippleDeleteEnabled,
                })
              }
              aria-label="Ripple delete"
              aria-pressed={state.rippleDeleteEnabled}
              title={
                state.rippleDeleteEnabled
                  ? "Ripple delete on: following clips close the gap"
                  : "Ripple delete off: deleting leaves a gap"
              }
            >
              <span className="text-[11px] font-medium">Ripple</span>
            </Button>
            <span className="mx-0.5 hidden h-4 w-px bg-border sm:block" />
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              disabled={!canAddVideo}
              onClick={() => {
                const outcome = addTrack(composition, "video");
                if (!outcome.track) return;
                updateComposition(() => outcome.composition);
                dispatch({ type: "SELECT_TRACK", trackId: outcome.track.id });
              }}
              aria-label="Add video track"
              title="Add video track"
            >
              <Video className="h-3.5 w-3.5" aria-hidden />
              <Plus className="h-3 w-3" aria-hidden />
              <span className="hidden sm:inline">Video</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              disabled={!canAddAudio}
              onClick={() => {
                const outcome = addTrack(composition, "audio");
                if (!outcome.track) return;
                updateComposition(() => outcome.composition);
                dispatch({ type: "SELECT_TRACK", trackId: outcome.track.id });
              }}
              aria-label="Add audio track"
              title="Add audio track"
            >
              <Music2 className="h-3.5 w-3.5" aria-hidden />
              <Plus className="h-3 w-3" aria-hidden />
              <span className="hidden sm:inline">Audio</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={cn("h-8 px-2", isDesktop && "touch-target h-7")}
              disabled={!canRemoveSelectedTrack}
              onClick={() => {
                if (!selectedTrack || !canRemoveSelectedTrack) return;
                const trackId = selectedTrack.id;
                updateComposition((current) => removeTrack(current, trackId));
                dispatch({ type: "CLEAR_CLIP_SELECTION" });
              }}
              aria-label="Delete empty selected track"
              title="Delete empty selected track"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Track</span>
            </Button>
            <span
              className="ml-1 hidden text-[10px] text-text-muted xl:inline"
              title="Drag the grip on a track label to reorder"
            >
              Drag grips to reorder
            </span>
          </div>
          {isDesktop ? (
            <div className="flex shrink-0 items-center gap-2">
              <span className="h-4 w-px bg-border" />
              <Slider
                className="w-24"
                min={editorConstants.MIN_ZOOM}
                max={editorConstants.MAX_ZOOM}
                step={0.05}
                value={[state.timelineZoom]}
                onValueChange={([value]) => {
                  if (typeof value === "number") {
                    dispatch({ type: "SET_ZOOM", zoom: value });
                  }
                }}
                aria-label="Timeline zoom"
              />
              <span className="w-10 text-center font-mono text-[11px] text-text-muted">
                {Math.round(state.timelineZoom * 100)}%
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 touch-target"
                onClick={() => dispatch({ type: "SET_ZOOM", zoom: 1 })}
                aria-label="Reset timeline zoom"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              </Button>
            </div>
          ) : (
            <span className="truncate px-1 text-[10px] text-text-muted">
              {selectedCount > 0
                ? `${selectedCount} selected`
                : "Select a clip to edit"}
            </span>
          )}
        </div>
      </div>

      <div ref={scrollRef} className="scrollbar-thin relative flex-1 overflow-auto touch-pan-x">
        <div
          style={{ width: contentWidth + labelWidthPx }}
          className="relative min-w-full"
        >
          <div
            role="slider"
            aria-label="Timeline playhead"
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={state.durationMs}
            aria-valuenow={Math.round(state.playheadMs)}
            aria-valuetext={playheadTimecode}
            tabIndex={0}
            className="sticky top-0 z-[var(--z-sticky)] flex h-7 cursor-pointer touch-none select-none items-end border-b border-border bg-surface-1"
            style={{ paddingLeft: labelWidthPx }}
            data-playhead-ruler
            {...scrubBind}
            onKeyDown={(event) => {
              if (event.metaKey || event.ctrlKey || event.altKey) {
                return;
              }
              const action = playheadKeyToAction(event, { fps });
              if (action) {
                event.preventDefault();
                dispatch(action);
              }
            }}
          >
            {rulerTicks}
            <PlayheadHandle
              x={playheadX}
              dragging={scrubbing}
              smooth={smoothSeek}
              label={playheadTimecode}
            />
          </div>

          <div className="relative">
            {displayTracks.map((track) => {
              const trackSelected = state.selectedTrackId === track.id;
              const TrackIcon = TRACK_ICONS[track.kind];
              const badge = trackBadges.get(track.id) ?? null;
              return (
                <div
                  key={track.id}
                  className={cn(
                    "group flex h-10 items-center border-b border-border/70",
                    trackSelected && "bg-primary/10 ring-1 ring-inset ring-primary/40",
                  )}
                  data-track-selected={trackSelected ? "true" : undefined}
                  data-track-kind={track.kind}
                  data-track-badge={badge ?? undefined}
                >
                  <div
                    className={cn(
                      "sticky left-0 z-[var(--z-sticky)] flex h-full shrink-0 items-center border-r border-border bg-sidebar",
                      trackSelected && "bg-primary/10",
                      isDesktop ? "justify-between gap-1 px-2" : "justify-center gap-0.5 px-1",
                    )}
                    style={{ width: labelWidthPx }}
                  >
                    <div className="flex min-w-0 items-center gap-0.5">
                      <button
                        type="button"
                        className="cursor-grab rounded p-0.5 text-text-muted hover:text-foreground active:cursor-grabbing"
                        aria-label={`Reorder ${track.name} track`}
                        title="Drag grip to reorder track"
                        onPointerDown={(event) => beginTrackReorder(track.id, event)}
                      >
                        <GripVertical className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => dispatch({ type: "SELECT_TRACK", trackId: track.id })}
                        className={cn(
                          "flex min-w-0 items-center truncate text-left text-[11px] font-medium",
                          isDesktop ? "gap-1.5" : "max-w-[2.25rem] gap-0.5",
                          trackSelected ? "text-primary" : "text-text-secondary",
                        )}
                        aria-pressed={trackSelected}
                        title={
                          badge
                            ? `${badge} · ${track.name} — selected track receives matching media`
                            : track.name
                        }
                      >
                        {badge ? (
                          <span
                            className={cn(
                              "shrink-0 rounded px-1 py-px font-mono text-[10px] font-semibold",
                              track.kind === "audio"
                                ? "bg-success/20 text-success"
                                : track.kind === "image"
                                  ? "bg-primary/20 text-primary"
                                  : "bg-warning/20 text-warning",
                            )}
                            aria-hidden
                          >
                            {badge}
                          </span>
                        ) : (
                          <TrackIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        )}
                        <span className={cn("truncate", !isDesktop && "sr-only")}>{track.name}</span>
                      </button>
                    </div>
                    <div className={cn("flex items-center", isDesktop ? "gap-0.5" : "gap-0")}>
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
                        className={cn(
                          "rounded p-0.5 text-text-muted hover:text-foreground",
                          isDesktop && "touch-target",
                        )}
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
                        className={cn(
                          "rounded p-0.5 text-text-muted hover:text-foreground",
                          isDesktop && "touch-target",
                        )}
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
                    onPointerDown={(event) => {
                      emptyPressRef.current = event.target === event.currentTarget;
                    }}
                    onClick={(event) => {
                      dispatch({ type: "SELECT_TRACK", trackId: track.id });
                      // Clicking empty track space seeks to that time.
                      if (emptyPressRef.current && event.target === event.currentTarget) {
                        seekToClientX(event.clientX);
                      }
                      emptyPressRef.current = false;
                    }}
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
                      const animatedVisual =
                        (clip.type === "image" || clip.type === "video") &&
                        (hasMotion(clip.motion) ||
                          clip.animation.preset !== "none" ||
                          !isInstantTransition(clip.transition.type));
                      const hasBadge =
                        animatedVisual ||
                        (clip.type === "audio" && (clip.fadeInMs > 0 || clip.fadeOutMs > 0)) ||
                        (clip.type === "watermark" && clip.visible) ||
                        clip.type === "video";
                      const disabled = track.locked || clip.locked;
                      const mediaRef =
                        "mediaId" in clip && clip.mediaId
                          ? mediaById.get(clip.mediaId)
                          : undefined;
                      const leftPx = (Math.max(0, leftMs) / 1000) * pixelsPerSecond;
                      const widthPx = Math.max((widthMs / 1000) * pixelsPerSecond, 28);

                      return (
                        <div
                          key={clip.id}
                          className="absolute top-1.5 z-[1] h-7"
                          style={{ left: leftPx, width: widthPx }}
                        >
                          <button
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
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                dispatch({
                                  type: "SELECT_CLIP",
                                  trackId: track.id,
                                  clipId: clip.id,
                                  additive: event.shiftKey || event.metaKey || event.ctrlKey,
                                });
                                return;
                              }
                              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
                                return;
                              }
                              if (disabled || !selectedClip) {
                                return;
                              }
                              event.preventDefault();
                              const direction = event.key === "ArrowRight" ? 1 : -1;
                              const amount = event.altKey ? SHIFT_NUDGE_MS : NUDGE_MS;
                              const delta = direction * amount;
                              if (event.shiftKey) {
                                nudgeSelected(delta, "resize");
                              } else if (event.metaKey || event.ctrlKey) {
                                nudgeSelected(delta, "trim-start");
                              } else {
                                nudgeSelected(delta, "move");
                              }
                            }}
                            aria-pressed={selectedClip}
                            disabled={disabled}
                            className={cn(
                              "flex h-full w-full touch-none items-center gap-1.5 overflow-hidden rounded border px-2 text-left text-[11px] text-foreground transition-shadow",
                              TRACK_TONE[clip.type],
                              selectedClip &&
                                "ring-2 ring-primary ring-offset-1 ring-offset-background",
                              disabled
                                ? "cursor-not-allowed opacity-60"
                                : "cursor-grab active:cursor-grabbing",
                            )}
                            title={
                              clip.type === "video"
                                ? `${clip.label} · ${formatTimecode(clip.durationMs)} (in ${formatTimecode(clip.sourceInMs)} – out ${formatTimecode(clip.sourceOutMs)})`
                                : `${clip.label} · ${formatTimecode(clip.durationMs)}`
                            }
                          >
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
                          </button>
                          {!disabled && selectedClip && clip.type === "video" ? (
                            <button
                              type="button"
                              aria-label={`Trim start of ${clip.label}`}
                              onPointerDown={(event) =>
                                beginClipDrag(event, clip, track, "trim-start")
                              }
                              className="absolute left-0 top-0 z-[1] h-full w-2.5 cursor-ew-resize rounded-l bg-primary/40"
                            />
                          ) : null}
                          {!disabled && selectedClip ? (
                            <button
                              type="button"
                              aria-label={
                                clip.type === "video"
                                  ? `Trim end of ${clip.label}`
                                  : `Resize ${clip.label}`
                              }
                              onPointerDown={(event) =>
                                beginClipDrag(event, clip, track, "resize")
                              }
                              className="absolute right-0 top-0 z-[1] h-full w-2.5 cursor-ew-resize rounded-r bg-primary/40"
                            />
                          ) : null}
                          {selectedClip &&
                          (clip.type === "image" || clip.type === "video") &&
                          clip.motion.keyframes.length > 0
                            ? clip.motion.keyframes.map((keyframe) => {
                                const kfLeft =
                                  ((keyframe.timeMs / Math.max(1, widthMs)) * widthPx) | 0;
                                return (
                                  <span
                                    key={keyframe.id}
                                    title={`${keyframe.property} @ ${Math.round(keyframe.timeMs)} ms`}
                                    aria-hidden
                                    className="pointer-events-none absolute top-0 z-[2] h-full w-0.5 bg-primary"
                                    style={{ left: Math.min(widthPx - 2, Math.max(0, kfLeft)) }}
                                  />
                                );
                              })
                            : null}
                        </div>
                      );
                    })}

                    {listTransitionBoundaries(state.composition)
                      .filter((boundary) => boundary.toClip.trackId === track.id)
                      .map((boundary) => {
                        const leftPx = (boundary.atMs / 1000) * pixelsPerSecond;
                        const active = !isInstantTransition(boundary.transition.type);
                        const selectedIncoming = state.selectedClipIds.includes(
                          boundary.toClip.id,
                        );
                        return (
                          <button
                            key={`transition-${boundary.toClip.id}`}
                            type="button"
                            title={
                              active
                                ? `${transitionLabel(boundary.transition.type)} · ${boundary.transition.durationMs} ms`
                                : "Drop a transition here"
                            }
                            aria-label={
                              active
                                ? `Edit ${transitionLabel(boundary.transition.type)} transition`
                                : `Add transition before ${boundary.toClip.label}`
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              dispatch({
                                type: "SELECT_CLIP",
                                trackId: boundary.toClip.trackId,
                                clipId: boundary.toClip.id,
                              });
                              dispatch({ type: "SELECT_TOOL", tool: "effects" });
                            }}
                            onDragOver={(event) => {
                              if (
                                event.dataTransfer.types.includes(TRANSITION_DRAG_MIME) ||
                                event.dataTransfer.types.includes("text/plain")
                              ) {
                                event.preventDefault();
                                event.dataTransfer.dropEffect = "copy";
                              }
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              const raw =
                                event.dataTransfer.getData(TRANSITION_DRAG_MIME) ||
                                event.dataTransfer.getData("text/plain");
                              if (!raw) return;
                              const result = applyTransitionType(
                                state.composition,
                                boundary.toClip.id,
                                raw as TransitionType,
                              );
                              if (result.applied) {
                                updateComposition(() => result.composition);
                                dispatch({
                                  type: "SELECT_CLIP",
                                  trackId: boundary.toClip.trackId,
                                  clipId: boundary.toClip.id,
                                });
                                dispatch({ type: "SELECT_TOOL", tool: "effects" });
                              }
                            }}
                            className={cn(
                              "absolute top-1/2 z-[3] flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[9px] font-bold",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-dashed border-border bg-surface-2 text-text-muted",
                              selectedIncoming && "ring-2 ring-primary ring-offset-1 ring-offset-background",
                            )}
                            style={{ left: leftPx }}
                          >
                            {active ? "T" : "+"}
                          </button>
                        );
                      })}
                  </div>
                </div>
              );
            })}

            <PlayheadLine x={playheadX} smooth={smoothSeek} bind={scrubBind} />

            {state.durationMs === 0 ? (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-text-muted"
                style={{ paddingLeft: labelWidthPx }}
              >
                Timeline is empty. Import video, images or audio in the media library and add them to the timeline.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
