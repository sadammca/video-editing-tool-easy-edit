"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Maximize,
  Pause,
  Play,
  RotateCw,
  Scissors,
  SkipBack,
  SkipForward,
  ZoomIn,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { StudioProject } from "@/features/projects/types";
import { useEditor } from "@/features/video-editor/editor-store";
import { useMediaPreviewUrls } from "@/hooks/use-media-preview-urls";
import { audioGainAt, evaluateComposition } from "@/lib/composition/evaluation";
import { formatFrameTimecode, stepFrameMs } from "@/lib/composition/time";
import {
  BLUR_LEVELS,
  BLUR_MAX_SIGMA_FRACTION,
  visualClips,
} from "@/lib/composition/transitions";
import {
  shapeAspectRatio,
  shapeSvgStrokeWidth,
} from "@/lib/composition/shapes";
import {
  updateClip,
} from "@/lib/composition/timeline";
import { fitSizeInContainer, zoomedPreviewSize } from "@/lib/preview/fit-size";
import { cn } from "@/lib/utils";
import { VideoSectionTrim } from "./video-section-trim";
import type {
  AudioClip,
  BackgroundSettings,
  EvaluatedFrame,
  EvaluatedLogoLayer,
  EvaluatedShapeLayer,
  EvaluatedTextLayer,
  EvaluatedVisualLayer,
  EvaluatedWatermarkLayer,
  FitMode,
  LogoAlignment,
  LogoClip,
  ProjectComposition,
  ShapeClip,
  ShapeKind,
  TextClip,
  VideoClip,
  WatermarkClip,
} from "@/types/composition";

function objectFit(fit: FitMode): React.CSSProperties["objectFit"] {
  return fit === "contain" ? "contain" : "cover";
}

function collectNeededMediaIds(composition: ProjectComposition, timeMs: number): string[] {
  const ids = new Set<string>();
  if (composition.background.type !== "solid" && composition.background.mediaId) {
    ids.add(composition.background.mediaId);
  }
  // Playing clips, clips about to start, and clips that may still be held for a transition.
  const clips = visualClips(composition);
  for (const clip of clips) {
    if (timeMs >= clip.startMs - 2_000 && timeMs < clip.startMs + clip.durationMs + 5_000) {
      ids.add(clip.mediaId);
    }
  }
  if (clips.length > 0 && !clips.some((clip) => ids.has(clip.mediaId))) {
    ids.add(clips[0]!.mediaId);
  }
  for (const track of composition.tracks) {
    if (!track.visible) {
      continue;
    }
    for (const clip of track.clips) {
      if (clip.type === "logo" || clip.type === "audio") {
        ids.add(clip.mediaId);
      } else if (clip.type === "watermark" && clip.visible && clip.mediaId) {
        ids.add(clip.mediaId);
      }
    }
  }
  return Array.from(ids);
}

/** Seek tolerance (seconds) while paused, so scrubbing lands on the exact frame. */
const PAUSED_SEEK_EPSILON_SEC = 0.002;

/**
 * CSS for one animated layer. Every value comes from the evaluated frame (the same channel
 * expressions the export prints for FFmpeg); nothing here animates on its own.
 * Transform order matches the export: flip, rotate, scale, translate. The blur filter and
 * the transition mask apply in the layer's own space, before the transform.
 */
function layerStyle(layer: EvaluatedVisualLayer): React.CSSProperties {
  const { state, mask } = layer;
  const style: React.CSSProperties = {
    zIndex: Math.round((layer.z + 4) * 100),
    transform: `translate(${state.x}%, ${state.y}%) scale(${state.scaleX}, ${state.scaleY}) rotate(${state.rotation}deg) scaleX(${layer.flipX ? -1 : 1}) scaleY(${layer.flipY ? -1 : 1})`,
    opacity: Math.max(0, Math.min(1, state.opacity)),
  };
  if (layer.blurLevel > 0) {
    style.filter = `blur(${(layer.blurLevel / BLUR_LEVELS) * BLUR_MAX_SIGMA_FRACTION * 100}cqw)`;
  }
  if (mask) {
    const reveal = Math.max(0, Math.min(1, mask.progress));
    const hidden = (1 - reveal) * 100;
    if (mask.kind === "wipe") {
      style.clipPath =
        mask.direction === "right"
          ? `inset(0 ${hidden}% 0 0)`
          : mask.direction === "left"
            ? `inset(0 0 0 ${hidden}%)`
            : mask.direction === "down"
              ? `inset(0 0 ${hidden}% 0)`
              : `inset(${hidden}% 0 0 0)`;
    } else {
      const edge = reveal * 100;
      const gradient =
        mask.direction === "close"
          ? `radial-gradient(circle farthest-corner at 50% 50%, transparent 0%, transparent ${100 - edge}%, black ${100 - edge}%)`
          : `radial-gradient(circle farthest-corner at 50% 50%, black 0%, black ${edge}%, transparent ${edge}%)`;
      style.maskImage = gradient;
      style.WebkitMaskImage = gradient;
    }
  }
  return style;
}

function LayerVideo({
  layer,
  url,
  isPlaying,
  playbackSpeed,
  onMediaError,
}: {
  layer: EvaluatedVisualLayer;
  url: string;
  isPlaying: boolean;
  playbackSpeed: number;
  onMediaError?: (message: string) => void;
}) {
  const clip = layer.clip as VideoClip;
  const videoRef = useRef<HTMLVideoElement>(null);
  const blurVideoRef = useRef<HTMLVideoElement>(null);
  const minSec = clip.sourceInMs / 1000;
  const maxSec = clip.sourceOutMs / 1000;
  const targetSec = Math.max(minSec, Math.min(maxSec, layer.sourceTimeMs / 1000));
  const effectiveRate = Math.max(0.25, Math.min(4, playbackSpeed * clip.playbackSpeed));
  // A held outgoing clip stays frozen on its last frame and is silent.
  const playing = isPlaying && !layer.hold;

  useEffect(() => {
    const sync = (video: HTMLVideoElement | null, isForeground: boolean) => {
      if (!video) return;
      // While paused (scrubbing / frame stepping) seek exactly; during
      // playback tolerate drift so the video is not constantly re-seeked.
      if (Math.abs(video.currentTime - targetSec) > (playing ? 0.25 : PAUSED_SEEK_EPSILON_SEC)) {
        video.currentTime = targetSec;
      }
      video.playbackRate = effectiveRate;
      if (isForeground) {
        video.muted = layer.audioGain === 0;
        video.volume = Math.max(0, Math.min(1, layer.audioGain));
      } else {
        video.muted = true;
      }
      if (playing) {
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    };
    sync(videoRef.current, true);
    sync(blurVideoRef.current, false);
  }, [effectiveRate, playing, layer.audioGain, targetSec, url]);

  if (layer.blurBackground) {
    return (
      <>
        <video
          ref={blurVideoRef}
          src={url}
          muted
          playsInline
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
        />
        <video
          ref={videoRef}
          src={url}
          playsInline
          onError={() => onMediaError?.(`Failed to decode video "${clip.label}".`)}
          className="absolute inset-0 h-full w-full object-contain"
        />
      </>
    );
  }
  return (
    <video
      ref={videoRef}
      src={url}
      playsInline
      onError={() => onMediaError?.(`Failed to decode video "${clip.label}".`)}
      className="absolute inset-0 h-full w-full"
      style={{ objectFit: objectFit(layer.fit) }}
    />
  );
}

/** One image or video layer of the current frame (playing clips and held outgoing clips). */
function VisualLayerView({
  layer,
  url,
  isPlaying,
  playbackSpeed,
  onMediaError,
}: {
  layer: EvaluatedVisualLayer;
  url: string | null;
  isPlaying: boolean;
  playbackSpeed: number;
  onMediaError?: (message: string) => void;
}) {
  let content: React.ReactNode;
  if (!url) {
    // Missing media is reported by the header warning and the media library badge. A missing
    // video draws nothing so the layers beneath stay visible.
    content =
      layer.kind === "image" ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs text-white">
          Missing image: {layer.clip.label}
        </div>
      ) : null;
  } else if (layer.kind === "video") {
    content = (
      <LayerVideo
        layer={layer}
        url={url}
        isPlaying={isPlaying}
        playbackSpeed={playbackSpeed}
        onMediaError={onMediaError}
      />
    );
  } else if (layer.blurBackground) {
    content = (
      <>
        <img
          src={url}
          alt=""
          aria-hidden
          draggable={false}
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
        />
        <img
          src={url}
          alt={layer.clip.label}
          draggable={false}
          onError={() => onMediaError?.(`Failed to decode image "${layer.clip.label}".`)}
          className="absolute inset-0 h-full w-full object-contain"
        />
      </>
    );
  } else {
    content = (
      <img
        src={url}
        alt={layer.clip.label}
        draggable={false}
        onError={() => onMediaError?.(`Failed to decode image "${layer.clip.label}".`)}
        className="absolute inset-0 h-full w-full"
        style={{ objectFit: objectFit(layer.fit) }}
      />
    );
  }
  if (!content) return null;
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={layerStyle(layer)}
      data-layer-role={layer.role}
      data-layer-kind={layer.kind}
      data-clip-id={layer.clip.id}
    >
      {content}
    </div>
  );
}

/**
 * All image and video layers in one stacking context. DOM order is stable (by clip id) and
 * paint order comes from `z-index`, so a video element is never moved in the DOM while it
 * plays (moving a media element pauses it).
 */
function VisualLayers({
  frame,
  urls,
  isPlaying,
  playbackSpeed,
  onMediaError,
}: {
  frame: EvaluatedFrame;
  urls: Record<string, string>;
  isPlaying: boolean;
  playbackSpeed: number;
  onMediaError?: (message: string) => void;
}) {
  const layers = [...frame.layers].sort((a, b) => a.clip.id.localeCompare(b.clip.id));
  return (
    <div className="absolute inset-0" style={{ zIndex: 0 }} data-testid="visual-layers">
      {frame.backdrops.map((backdrop) => (
        <div
          key={`backdrop-${backdrop.color}`}
          className="absolute inset-0"
          data-testid="transition-backdrop"
          style={{
            zIndex: Math.round((backdrop.z + 4) * 100),
            background: backdrop.color === "white" ? "#ffffff" : "#000000",
          }}
        />
      ))}
      {layers.map((layer) => (
        <VisualLayerView
          key={layer.clip.id}
          layer={layer}
          url={urls[layer.mediaId] ?? null}
          isPlaying={isPlaying}
          playbackSpeed={playbackSpeed}
          onMediaError={onMediaError}
        />
      ))}
    </div>
  );
}

function BackgroundMedia({
  background,
  url,
  isPlaying,
  timeMs,
  playbackSpeed,
  onMediaError,
}: {
  background: BackgroundSettings;
  url: string | null;
  isPlaying: boolean;
  timeMs: number;
  playbackSpeed: number;
  onMediaError?: (message: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const blurVideoRef = useRef<HTMLVideoElement>(null);
  const backgroundStyle: React.CSSProperties = {
    transform: `translate(${background.x}%, ${background.y}%) scale(${background.scale / 100})`,
    opacity: background.opacity / 100,
  };

  useEffect(() => {
    const syncVideo = (video: HTMLVideoElement | null) => {
      if (!video || background.type !== "video") {
        return;
      }
      const rawSeconds = timeMs / 1000;
      const targetSeconds =
        Number.isFinite(video.duration) && video.duration > 0
          ? rawSeconds % video.duration
          : rawSeconds;
      if (Math.abs(video.currentTime - targetSeconds) > (isPlaying ? 0.35 : PAUSED_SEEK_EPSILON_SEC)) {
        video.currentTime = targetSeconds;
      }
      video.playbackRate = playbackSpeed;
      if (isPlaying) {
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    };

    syncVideo(videoRef.current);
    syncVideo(blurVideoRef.current);
  }, [background.type, isPlaying, playbackSpeed, timeMs, url]);

  if (background.type === "solid" || !url) {
    return null;
  }

  if (background.type === "video") {
    if (background.fit === "blur") {
      return (
        <div className="absolute inset-0 overflow-hidden" style={backgroundStyle}>
          <video
            ref={blurVideoRef}
            src={url}
            muted
            loop
            playsInline
            aria-hidden
            className="absolute inset-0 h-full w-full scale-110 object-cover"
            style={{ filter: `blur(${background.blur}px)` }}
          />
          <video
            ref={videoRef}
            src={url}
            muted
            loop
            playsInline
            onError={() => onMediaError?.("Failed to play background video.")}
            className="absolute inset-0 h-full w-full object-contain"
          />
        </div>
      );
    }
    return (
      <div className="absolute inset-0 overflow-hidden" style={backgroundStyle}>
        <video
          ref={videoRef}
          src={url}
          muted
          loop
          playsInline
          onError={() => onMediaError?.("Failed to play background video.")}
          className="h-full w-full"
          style={{ objectFit: objectFit(background.fit === "contain" ? "contain" : "cover") }}
        />
      </div>
    );
  }

  if (background.fit === "blur") {
    return (
      <div className="absolute inset-0 overflow-hidden" style={backgroundStyle}>
        <img
          src={url}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover"
          style={{ filter: `blur(${background.blur}px)` }}
        />
        <img
          src={url}
          alt="Background"
          onError={() => onMediaError?.("Failed to load background image.")}
          className="absolute inset-0 h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden" style={backgroundStyle}>
      <img
        src={url}
        alt="Background"
        onError={() => onMediaError?.("Failed to load background image.")}
        className="h-full w-full"
        style={{ objectFit: objectFit(background.fit === "contain" ? "contain" : "cover") }}
      />
    </div>
  );
}

function logoPositionStyle(alignment: LogoAlignment, margin: number): React.CSSProperties {
  const inset = `${margin}%`;
  switch (alignment) {
    case "top-left":
      return { left: inset, top: inset };
    case "top-center":
      return { left: "50%", top: inset, transform: "translateX(-50%)" };
    case "top-right":
      return { right: inset, top: inset };
    case "center":
      return { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
    case "bottom-left":
      return { left: inset, bottom: inset };
    case "bottom-center":
      return { left: "50%", bottom: inset, transform: "translateX(-50%)" };
    case "bottom-right":
      return { right: inset, bottom: inset };
  }
}

interface LogoDragState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  /** Largest |x| / |y| (canvas %) that keeps the logo fully inside the frame. */
  limitX: number;
  limitY: number;
  canvasWidth: number;
  canvasHeight: number;
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Keep rotation in the inspector range (−180…180). */
function normalizeRotationDeg(degrees: number): number {
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180;
  return Number(wrapped.toFixed(1));
}

const OVERLAY_RESIZE_CORNERS = [
  { key: "nw", className: "-left-2 -top-2 cursor-nwse-resize" },
  { key: "ne", className: "-right-2 -top-2 cursor-nesw-resize" },
  { key: "sw", className: "-left-2 -bottom-2 cursor-nesw-resize" },
  { key: "se", className: "-right-2 -bottom-2 cursor-nwse-resize" },
] as const;

function OverlayTransformHandles({
  label,
  onResize,
  onRotate,
}: {
  label: string;
  onResize: (event: React.PointerEvent<HTMLElement>) => void;
  onRotate: (event: React.PointerEvent<HTMLElement>) => void;
}) {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-0 h-4 w-px -translate-x-1/2 -translate-y-full bg-primary"
      />
      <button
        type="button"
        aria-label={`Rotate ${label}`}
        title="Drag to rotate"
        onPointerDown={onRotate}
        className="absolute left-1/2 top-0 z-[1] flex h-5 w-5 -translate-x-1/2 -translate-y-[1.35rem] cursor-grab touch-none items-center justify-center rounded-full border border-primary-foreground bg-primary text-primary-foreground shadow-sm active:cursor-grabbing"
      >
        <RotateCw className="h-3 w-3" aria-hidden />
      </button>
      {OVERLAY_RESIZE_CORNERS.map((corner) => (
        <button
          key={corner.key}
          type="button"
          aria-label={`Resize ${label}`}
          title="Drag to resize"
          onPointerDown={onResize}
          className={cn(
            "absolute z-[1] h-4 w-4 touch-none rounded-sm border border-primary-foreground bg-primary shadow-sm",
            corner.className,
          )}
        />
      ))}
    </>
  );
}

function LogoLayer({
  layer,
  url,
  onMediaError,
}: {
  layer: EvaluatedLogoLayer;
  url: string | null;
  onMediaError?: (message: string) => void;
}) {
  const { state, dispatch, updateComposition } = useEditor();
  const dragRef = useRef<LogoDragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const clip = layer.clip;
  const trackLocked =
    state.composition.tracks.find((track) => track.id === clip.trackId)?.locked ?? false;
  const locked = trackLocked || clip.locked;
  const selected = state.selectedClipIds.includes(clip.id);

  if (!url) {
    return null;
  }

  const select = () => {
    dispatch({ type: "SELECT_CLIP", trackId: clip.trackId, clipId: clip.id });
    dispatch({ type: "SELECT_TOOL", tool: "branding" });
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    select();
    if (locked) {
      return;
    }
    const element = event.currentTarget;
    const canvas = element.parentElement;
    if (!canvas) {
      return;
    }
    event.preventDefault();
    const canvasRect = canvas.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const canvasWidth = Math.max(1, canvasRect.width);
    const canvasHeight = Math.max(1, canvasRect.height);
    // Current centre, regardless of preset or custom mode, as an offset from the canvas centre.
    const centerX = ((rect.left + rect.width / 2 - canvasRect.left) / canvasWidth) * 100 - 50;
    const centerY = ((rect.top + rect.height / 2 - canvasRect.top) / canvasHeight) * 100 - 50;
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const limitX = Math.max(0, 50 - (rect.width / canvasWidth) * 50);
    const limitY = Math.max(0, 50 - (rect.height / canvasHeight) * 50);
    const startTransform = clip.transform;
    dragRef.current = {
      pointerId: event.pointerId,
      startClientX,
      startClientY,
      startX: centerX,
      startY: centerY,
      limitX,
      limitY,
      canvasWidth,
      canvasHeight,
    };
    setDragging(true);

    // Window listeners survive the select() re-render that would drop element capture.
    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) {
        return;
      }
      const dx = ((moveEvent.clientX - startClientX) / canvasWidth) * 100;
      const dy = ((moveEvent.clientY - startClientY) / canvasHeight) * 100;
      const x = Number(clampNumber(centerX + dx, -limitX, limitX).toFixed(2));
      const y = Number(clampNumber(centerY + dy, -limitY, limitY).toFixed(2));
      updateComposition(
        (current) =>
          updateClip<LogoClip>(current, clip.id, {
            positionMode: "custom",
            transform: { ...startTransform, x, y },
          }),
        `logo-${clip.id}-drag`,
      );
    };
    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== event.pointerId) {
        return;
      }
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const positionStyle: React.CSSProperties =
    clip.positionMode === "custom"
      ? {
          left: `${50 + clip.transform.x}%`,
          top: `${50 + clip.transform.y}%`,
          transform: "translate(-50%, -50%)",
        }
      : logoPositionStyle(clip.alignment, clip.margin);

  return (
    <div
      role="group"
      aria-label={`Logo ${clip.label}`}
      data-logo-id={clip.id}
      onPointerDown={handlePointerDown}
      className={
        "absolute touch-none select-none rounded-sm outline-offset-2 " +
        (locked ? "cursor-default" : dragging ? "cursor-grabbing" : "cursor-grab") +
        (selected
          ? " outline outline-2 outline-primary"
          : locked
            ? ""
            : " hover:outline hover:outline-1 hover:outline-dashed hover:outline-primary")
      }
      style={{
        ...positionStyle,
        width: `${layer.transform.scale}%`,
        opacity: layer.transform.opacity / 100,
      }}
    >
      <img
        src={url}
        alt={clip.label}
        draggable={false}
        onError={() => onMediaError?.(`Failed to decode logo "${clip.label}".`)}
        className="pointer-events-none h-auto w-full object-contain"
        style={{ transform: `rotate(${layer.transform.rotation}deg)`, transformOrigin: "center" }}
      />
    </div>
  );
}

interface TextDragState {
  mode: "move" | "resize" | "rotate";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startScale: number;
  startRotation: number;
  centerClientX: number;
  centerClientY: number;
  canvasWidth: number;
  canvasHeight: number;
}

function TextItem({ layer }: { layer: EvaluatedTextLayer }) {
  const { clip, transform } = layer;
  const { state, dispatch, updateComposition } = useEditor();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<TextDragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const trackLocked =
    state.composition.tracks.find((track) => track.id === clip.trackId)?.locked ?? false;
  const locked = trackLocked || clip.locked;
  const selected = state.selectedClipIds.includes(clip.id);
  const scale = transform.scale / 100;

  const select = () => {
    dispatch({ type: "SELECT_CLIP", trackId: clip.trackId, clipId: clip.id });
    dispatch({ type: "SELECT_TOOL", tool: "text" });
  };

  const beginDrag = (
    event: React.PointerEvent<HTMLElement>,
    mode: TextDragState["mode"],
  ) => {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    select();
    const wrapper = wrapperRef.current;
    const canvas = wrapper?.parentElement;
    if (locked || !wrapper || !canvas) {
      return;
    }
    event.preventDefault();
    const canvasRect = canvas.getBoundingClientRect();
    const rect = wrapper.getBoundingClientRect();
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startX = clip.transform.x;
    const startY = clip.transform.y;
    const startScale = clip.transform.scale;
    const startRotation = clip.transform.rotation;
    const startTransform = clip.transform;
    const centerClientX = rect.left + rect.width / 2;
    const centerClientY = rect.top + rect.height / 2;
    const canvasWidth = Math.max(1, canvasRect.width);
    const canvasHeight = Math.max(1, canvasRect.height);
    dragRef.current = {
      mode,
      pointerId: event.pointerId,
      startClientX,
      startClientY,
      startX,
      startY,
      startScale,
      startRotation,
      centerClientX,
      centerClientY,
      canvasWidth,
      canvasHeight,
    };
    setDragging(true);

    // Window listeners survive the select() re-render that would drop element capture.
    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) {
        return;
      }
      if (mode === "move") {
        const dx = ((moveEvent.clientX - startClientX) / canvasWidth) * 100;
        const dy = ((moveEvent.clientY - startClientY) / canvasHeight) * 100;
        const x = Number(clampNumber(startX + dx, -50, 50).toFixed(2));
        const y = Number(clampNumber(startY + dy, -50, 50).toFixed(2));
        updateComposition(
          (current) =>
            updateClip<TextClip>(current, clip.id, {
              transform: { ...startTransform, x, y },
            }),
          `text-${clip.id}-drag`,
        );
        return;
      }
      if (mode === "resize") {
        const startDistance = Math.hypot(
          startClientX - centerClientX,
          startClientY - centerClientY,
        );
        const distance = Math.hypot(
          moveEvent.clientX - centerClientX,
          moveEvent.clientY - centerClientY,
        );
        const nextScale = Math.round(
          clampNumber(startScale * (distance / Math.max(1, startDistance)), 2, 400),
        );
        updateComposition(
          (current) =>
            updateClip<TextClip>(current, clip.id, {
              transform: { ...startTransform, scale: nextScale },
            }),
          `text-${clip.id}-resize`,
        );
        return;
      }
      const startAngle = Math.atan2(
        startClientY - centerClientY,
        startClientX - centerClientX,
      );
      const angle = Math.atan2(
        moveEvent.clientY - centerClientY,
        moveEvent.clientX - centerClientX,
      );
      const rotation = normalizeRotationDeg(
        startRotation + ((angle - startAngle) * 180) / Math.PI,
      );
      updateComposition(
        (current) =>
          updateClip<TextClip>(current, clip.id, {
            transform: { ...startTransform, rotation },
          }),
        `text-${clip.id}-rotate`,
      );
    };
    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== event.pointerId) {
        return;
      }
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  return (
    <div
      ref={wrapperRef}
      role="group"
      aria-label={`Text ${clip.label}`}
      data-text-id={clip.id}
      onPointerDown={(event) => beginDrag(event, "move")}
      className={
        "absolute max-w-[88%] touch-none select-none outline-offset-2 " +
        (locked ? "cursor-default" : dragging ? "cursor-grabbing" : "cursor-grab") +
        (selected
          ? " outline outline-2 outline-primary"
          : locked
            ? ""
            : " hover:outline hover:outline-1 hover:outline-dashed hover:outline-primary")
      }
      style={{
        left: `${50 + transform.x}%`,
        top: `${50 + transform.y}%`,
        transform: `translate(-50%, -50%) scale(${scale}) rotate(${transform.rotation}deg) scaleX(${transform.flipX ? -1 : 1}) scaleY(${transform.flipY ? -1 : 1})`,
        opacity: Math.max(0, Math.min(1, transform.opacity / 100)),
        transformOrigin: "center",
      }}
    >
      <div
        className="pointer-events-none whitespace-pre-wrap"
        style={{
          color: clip.color,
          fontFamily: clip.fontFamily,
          fontWeight: clip.fontWeight,
          fontSize: `${(clip.fontSize / 1920) * 100}cqw`,
          textAlign: clip.align,
          lineHeight: 1.18,
          textShadow: "0 2px 18px rgba(0,0,0,0.35)",
        }}
      >
        {clip.text}
      </div>
      {selected && !locked ? (
        <OverlayTransformHandles
          label={clip.label}
          onResize={(event) => beginDrag(event, "resize")}
          onRotate={(event) => beginDrag(event, "rotate")}
        />
      ) : null}
    </div>
  );
}

function TextLayer({ frame }: { frame: EvaluatedFrame }) {
  return (
    <>
      {frame.text.map((layer) => (
        <TextItem key={layer.clip.id} layer={layer} />
      ))}
    </>
  );
}

interface ShapeDragState {
  mode: "move" | "resize" | "rotate";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startScale: number;
  startRotation: number;
  centerClientX: number;
  centerClientY: number;
  canvasWidth: number;
  canvasHeight: number;
}

function ShapeItem({ layer }: { layer: EvaluatedShapeLayer }) {
  const { clip, transform } = layer;
  const { state, dispatch, updateComposition } = useEditor();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<ShapeDragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const trackLocked =
    state.composition.tracks.find((track) => track.id === clip.trackId)?.locked ?? false;
  const locked = trackLocked || clip.locked;
  const selected = state.selectedClipIds.includes(clip.id);

  const select = () => {
    dispatch({ type: "SELECT_CLIP", trackId: clip.trackId, clipId: clip.id });
    dispatch({ type: "SELECT_TOOL", tool: "text" });
  };

  const beginDrag = (
    event: React.PointerEvent<HTMLElement>,
    mode: ShapeDragState["mode"],
  ) => {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    select();
    const wrapper = wrapperRef.current;
    const canvas = wrapper?.parentElement;
    if (locked || !wrapper || !canvas) {
      return;
    }
    event.preventDefault();
    const canvasRect = canvas.getBoundingClientRect();
    const rect = wrapper.getBoundingClientRect();
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startX = clip.transform.x;
    const startY = clip.transform.y;
    const startScale = clip.transform.scale;
    const startRotation = clip.transform.rotation;
    const startTransform = clip.transform;
    const centerClientX = rect.left + rect.width / 2;
    const centerClientY = rect.top + rect.height / 2;
    const canvasWidth = Math.max(1, canvasRect.width);
    const canvasHeight = Math.max(1, canvasRect.height);
    dragRef.current = {
      mode,
      pointerId: event.pointerId,
      startClientX,
      startClientY,
      startX,
      startY,
      startScale,
      startRotation,
      centerClientX,
      centerClientY,
      canvasWidth,
      canvasHeight,
    };
    setDragging(true);

    // Window listeners survive the select() re-render that would drop element capture.
    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) {
        return;
      }
      if (mode === "move") {
        const dx = ((moveEvent.clientX - startClientX) / canvasWidth) * 100;
        const dy = ((moveEvent.clientY - startClientY) / canvasHeight) * 100;
        // Keep the shape centre on the canvas so it can always be grabbed again.
        const x = Number(clampNumber(startX + dx, -50, 50).toFixed(2));
        const y = Number(clampNumber(startY + dy, -50, 50).toFixed(2));
        updateComposition(
          (current) =>
            updateClip<ShapeClip>(current, clip.id, {
              transform: { ...startTransform, x, y },
            }),
          `shape-${clip.id}-drag`,
        );
        return;
      }
      if (mode === "resize") {
        const startDistance = Math.hypot(
          startClientX - centerClientX,
          startClientY - centerClientY,
        );
        const distance = Math.hypot(
          moveEvent.clientX - centerClientX,
          moveEvent.clientY - centerClientY,
        );
        const scale = Math.round(
          clampNumber(startScale * (distance / Math.max(1, startDistance)), 2, 400),
        );
        updateComposition(
          (current) =>
            updateClip<ShapeClip>(current, clip.id, {
              transform: { ...startTransform, scale },
            }),
          `shape-${clip.id}-resize`,
        );
        return;
      }
      const startAngle = Math.atan2(
        startClientY - centerClientY,
        startClientX - centerClientX,
      );
      const angle = Math.atan2(
        moveEvent.clientY - centerClientY,
        moveEvent.clientX - centerClientX,
      );
      const rotation = normalizeRotationDeg(
        startRotation + ((angle - startAngle) * 180) / Math.PI,
      );
      updateComposition(
        (current) =>
          updateClip<ShapeClip>(current, clip.id, {
            transform: { ...startTransform, rotation },
          }),
        `shape-${clip.id}-rotate`,
      );
    };
    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== event.pointerId) {
        return;
      }
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  return (
    <div
      ref={wrapperRef}
      role="group"
      aria-label={`${clip.label} shape`}
      data-shape-id={clip.id}
      data-shape-kind={clip.shape}
      onPointerDown={(event) => beginDrag(event, "move")}
      className={
        "absolute touch-none select-none outline-offset-2 " +
        (locked ? "cursor-default" : dragging ? "cursor-grabbing" : "cursor-grab") +
        (selected
          ? " outline outline-2 outline-primary"
          : locked
            ? ""
            : " hover:outline hover:outline-1 hover:outline-dashed hover:outline-primary")
      }
      style={{
        left: `${50 + transform.x}%`,
        top: `${50 + transform.y}%`,
        width: `${transform.scale}%`,
        aspectRatio: shapeAspectRatio(clip.shape),
        transform: `translate(-50%, -50%) rotate(${transform.rotation}deg) scaleX(${transform.flipX ? -1 : 1}) scaleY(${transform.flipY ? -1 : 1})`,
        opacity: Math.max(0, Math.min(1, transform.opacity / 100)),
      }}
    >
      <div className="pointer-events-none relative h-full w-full">
        <ShapeGeometry kind={clip.shape} fill={clip.fill} stroke={clip.stroke} strokeWidth={clip.strokeWidth} />
        {clip.text.trim() ? (
          <span
            className="absolute inset-0 flex items-center justify-center overflow-hidden px-[10%] text-center leading-tight whitespace-pre-wrap break-words"
            style={{
              color: clip.textColor,
              fontFamily: clip.fontFamily,
              fontWeight: clip.fontWeight,
              fontSize: `${(clip.fontSize / 1920) * 100}cqw`,
            }}
          >
            {clip.text}
          </span>
        ) : null}
      </div>
      {selected && !locked ? (
        <OverlayTransformHandles
          label={clip.label}
          onResize={(event) => beginDrag(event, "resize")}
          onRotate={(event) => beginDrag(event, "rotate")}
        />
      ) : null}
    </div>
  );
}

function ShapeGeometry({
  kind,
  fill,
  stroke,
  strokeWidth,
}: {
  kind: ShapeKind;
  fill: string | null;
  stroke: string;
  strokeWidth: number;
}) {
  const fillColor = fill ?? "none";
  const hasStroke = strokeWidth > 0;
  const strokeColor = hasStroke ? stroke : "none";
  const sw = shapeSvgStrokeWidth(strokeWidth);
  const common = {
    fill: fillColor,
    stroke: strokeColor,
    strokeWidth: sw,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };

  return (
    <svg
      viewBox="0 0 100 100"
      className="h-full w-full"
      aria-hidden
      preserveAspectRatio="none"
    >
      {kind === "rectangle" ? <rect x="4" y="4" width="92" height="92" {...common} /> : null}
      {kind === "rounded-rectangle" ? (
        <rect x="4" y="4" width="92" height="92" rx="14" ry="14" {...common} />
      ) : null}
      {kind === "circle" ? <circle cx="50" cy="50" r="46" {...common} /> : null}
      {kind === "ellipse" ? <ellipse cx="50" cy="50" rx="46" ry="32" {...common} /> : null}
      {kind === "triangle" ? (
        <polygon points="50,6 94,94 6,94" {...common} />
      ) : null}
      {kind === "diamond" ? (
        <polygon points="50,4 96,50 50,96 4,50" {...common} />
      ) : null}
      {kind === "line" ? (
        <line x1="4" y1="50" x2="96" y2="50" stroke={hasStroke ? stroke : fill ?? stroke} strokeWidth={Math.max(sw, 6)} strokeLinecap="round" />
      ) : null}
      {kind === "arrow" ? (
        <polygon points="4,35 62,35 62,18 96,50 62,82 62,65 4,65" {...common} />
      ) : null}
    </svg>
  );
}

function ShapeLayer({ frame }: { frame: EvaluatedFrame }) {
  return (
    <>
      {frame.shapes.map((layer) => (
        <ShapeItem key={layer.clip.id} layer={layer} />
      ))}
    </>
  );
}

function AudioClipPlayer({
  clip,
  url,
  playheadMs,
  isPlaying,
  playbackSpeed,
  onMediaError,
}: {
  clip: AudioClip;
  url: string | null;
  playheadMs: number;
  isPlaying: boolean;
  playbackSpeed: number;
  onMediaError?: (message: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const active = playheadMs >= clip.startMs && playheadMs < clip.startMs + clip.durationMs;
  const gain = active ? audioGainAt(clip, playheadMs) : 0;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !url) {
      return;
    }
    const expected = (clip.trimStartMs + Math.max(0, playheadMs - clip.startMs)) / 1000;
    if (Math.abs(audio.currentTime - expected) > (isPlaying ? 0.3 : PAUSED_SEEK_EPSILON_SEC)) {
      audio.currentTime = expected;
    }
    audio.volume = Math.max(0, Math.min(1, gain));
    audio.playbackRate = playbackSpeed;
    if (isPlaying && active) {
      void audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  }, [active, clip.startMs, clip.trimStartMs, gain, isPlaying, playbackSpeed, playheadMs, url]);

  if (!url) {
    return null;
  }
  return (
    <audio
      ref={audioRef}
      src={url}
      preload="auto"
      onError={() => onMediaError?.(`Failed to decode audio "${clip.label}".`)}
      className="hidden"
    />
  );
}

function PreviewControls({
  project,
  aspectRatio,
}: {
  project: StudioProject;
  aspectRatio: number;
}) {
  const { state, dispatch, selectedClip } = useEditor();
  const [previewZoom, setPreviewZoom] = useState(100);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [sectionTrimOpen, setSectionTrimOpen] = useState(false);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);
  const reportMediaError = useCallback((message: string) => {
    setPlaybackError(message);
  }, []);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }
    const update = () => {
      const styles = getComputedStyle(element);
      const padX =
        (Number.parseFloat(styles.paddingLeft) || 0) +
        (Number.parseFloat(styles.paddingRight) || 0);
      const padY =
        (Number.parseFloat(styles.paddingTop) || 0) +
        (Number.parseFloat(styles.paddingBottom) || 0);
      setContainerSize({
        width: Math.max(0, element.clientWidth - padX),
        height: Math.max(0, element.clientHeight - padY),
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = useMemo(
    () => fitSizeInContainer(containerSize.width, containerSize.height, aspectRatio),
    [aspectRatio, containerSize.height, containerSize.width],
  );
  const zoomed = useMemo(
    () => zoomedPreviewSize(fit, previewZoom),
    [fit, previewZoom],
  );

  const resetFit = useCallback(() => {
    setPreviewZoom(100);
    const viewport = viewportRef.current;
    if (viewport) {
      viewport.scrollTo({ left: 0, top: 0 });
    }
  }, []);

  const selectedVideo =
    selectedClip?.type === "video" ? (selectedClip as VideoClip) : null;
  const selectedVideoMedia = selectedVideo
    ? (project.mediaItems.find((item) => item.id === selectedVideo.mediaId) ?? null)
    : null;
  const hasSelection = state.selectedClipIds.length > 0;

  const errors = useMemo(() => {
    const list: string[] = [];
    const missing = project.mediaItems.filter((item) => item.availability === "missing");
    if (missing.length > 0) {
      list.push(`${missing.length} media file${missing.length === 1 ? " is" : "s are"} missing.`);
    }
    if (playbackError) {
      list.push(playbackError);
    }
    return list;
  }, [playbackError, project.mediaItems]);

  return (
    <>
      <div
        ref={viewportRef}
        className="flex min-h-0 flex-1 items-start justify-center overflow-auto bg-background p-3 sm:p-4"
        data-preview-viewport
      >
        <div
          className={cn(
            "relative shrink-0 overflow-hidden rounded-lg border bg-black shadow-lg",
            hasSelection ? "border-primary ring-2 ring-primary/60" : "border-border",
          )}
          style={{
            width: zoomed.width || undefined,
            height: zoomed.height || undefined,
            aspectRatio: zoomed.width ? undefined : String(aspectRatio),
            maxWidth: zoomed.width ? undefined : "100%",
          }}
          data-preview-frame
          data-preview-zoom={previewZoom}
        >
          <PreviewCanvas project={project} onMediaError={reportMediaError} />
          {state.durationMs === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black/30 p-6 text-center">
              <div>
                <p className="text-sm font-medium text-white">Add a video or image to start</p>
                <p className="mt-1 text-xs text-white/70">
                  Import videos or images in the media library, then add them to the timeline.
                </p>
              </div>
            </div>
          ) : null}
          {errors.length > 0 ? (
            <div
              role="alert"
              className="absolute left-2 top-2 flex items-center gap-1.5 rounded bg-destructive/90 px-2 py-1 text-[11px] text-destructive-foreground"
            >
              <AlertTriangle className="h-3 w-3" aria-hidden />
              {errors[0]}
            </div>
          ) : null}
        </div>
      </div>

      {selectedVideo ? (
        <section aria-label="Preview section trim" className="shrink-0 border-t border-border bg-sidebar">
          <div className="flex items-center justify-between gap-2 px-3 py-1.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-text-secondary">
              <Scissors className="h-3.5 w-3.5 text-text-muted" aria-hidden />
              Section trim
            </p>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1 px-2 text-[11px]"
              aria-expanded={sectionTrimOpen}
              aria-controls="preview-section-trim-panel"
              aria-label={sectionTrimOpen ? "Hide section trim" : "Show section trim"}
              onClick={() => {
                setSectionTrimOpen((open) => !open);
                if (sectionTrimOpen) {
                  setSectionError(null);
                }
              }}
            >
              {sectionTrimOpen ? "Hide" : "Show"}
              {sectionTrimOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              )}
            </Button>
          </div>
          {sectionTrimOpen ? (
            <div
              id="preview-section-trim-panel"
              className="max-h-[40vh] overflow-y-auto"
            >
              <VideoSectionTrim
                clip={selectedVideo}
                media={selectedVideoMedia}
                fps={state.composition.settings.frameRate}
                onError={setSectionError}
                onApplied={() => {
                  setSectionError(null);
                  setSectionTrimOpen(false);
                }}
                variant="dock"
              />
              {sectionError ? (
                <p role="alert" className="px-3 pb-2 text-[11px] text-error">
                  {sectionError}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-center gap-2 border-t border-border bg-surface-1 px-2 py-2 sm:gap-3 sm:px-4">
        <Button
          size="icon"
          variant="ghost"
          className="touch-target"
          onClick={() => dispatch({ type: "SET_PLAYHEAD", playheadMs: 0 })}
          aria-label="Jump to start"
        >
          <SkipBack className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="touch-target"
          onClick={() =>
            dispatch({
              type: "SET_PLAYHEAD",
              playheadMs: stepFrameMs(
                state.playheadMs,
                -1,
                state.composition.settings.frameRate,
              ),
            })
          }
          disabled={state.durationMs === 0}
          aria-label="Previous frame"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="secondary"
          className="touch-target"
          onClick={() => dispatch({ type: "TOGGLE_PLAY" })}
          aria-label={state.isPlaying ? "Pause" : "Play"}
          disabled={state.durationMs === 0}
        >
          {state.isPlaying ? (
            <Pause className="h-4 w-4" aria-hidden />
          ) : (
            <Play className="h-4 w-4" aria-hidden />
          )}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="touch-target"
          onClick={() =>
            dispatch({
              type: "SET_PLAYHEAD",
              playheadMs: stepFrameMs(
                state.playheadMs,
                1,
                state.composition.settings.frameRate,
              ),
            })
          }
          disabled={state.durationMs === 0}
          aria-label="Next frame"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="hidden touch-target sm:inline-flex"
          onClick={() =>
            dispatch({ type: "SET_PLAYHEAD", playheadMs: state.durationMs })
          }
          aria-label="Jump to end"
        >
          <SkipForward className="h-4 w-4" aria-hidden />
        </Button>
        <span
          className="font-mono text-xs text-text-secondary"
          data-preview-timecode
        >
          {formatFrameTimecode(state.playheadMs, state.composition.settings.frameRate)} /{" "}
          {formatFrameTimecode(state.durationMs, state.composition.settings.frameRate)}
        </span>
        <Slider
          className="mx-1 hidden w-32 sm:mx-2 sm:flex sm:w-40"
          min={0}
          max={Math.max(1, state.durationMs)}
          step={10}
          value={[state.playheadMs]}
          onValueChange={(value) =>
            dispatch({ type: "SET_PLAYHEAD", playheadMs: value[0] ?? 0 })
          }
          aria-label="Preview playhead"
        />
        <label className="hidden items-center gap-1 text-[11px] text-text-muted sm:flex">
          Speed
          <select
            value={state.playbackSpeed}
            onChange={(event) =>
              dispatch({ type: "SET_PLAYBACK_SPEED", speed: Number(event.target.value) })
            }
            className="h-7 rounded border border-input bg-surface-2 px-1 text-xs text-foreground"
            aria-label="Playback speed"
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
              <option key={speed} value={speed}>
                {speed}×
              </option>
            ))}
          </select>
        </label>
        <div className="ml-1 flex items-center gap-2 sm:ml-2">
          <ZoomIn className="hidden h-3.5 w-3.5 text-text-muted sm:block" aria-hidden />
          <Slider
            className="w-20 sm:w-24"
            min={50}
            max={150}
            step={5}
            value={[previewZoom]}
            onValueChange={(value) => setPreviewZoom(value[0] ?? 100)}
            aria-label="Preview zoom"
          />
          <span className="w-9 text-right font-mono text-[11px] text-text-muted">
            {previewZoom}%
          </span>
        </div>
        <Button variant="ghost" size="sm" className="touch-target" onClick={resetFit}>
          <Maximize className="h-3.5 w-3.5" aria-hidden />
          Fit
        </Button>
      </div>
    </>
  );
}

function PreviewCanvas({
  project,
  onMediaError,
}: {
  project: StudioProject;
  onMediaError?: (message: string) => void;
}) {
  const { state, dispatch } = useEditor();
  const neededIds = useMemo(
    () => collectNeededMediaIds(state.composition, state.playheadMs),
    [state.composition, state.playheadMs],
  );
  const media = useMediaPreviewUrls(project.mediaItems, neededIds);
  const frame = evaluateComposition(
    state.composition,
    state.playheadMs,
    project.mediaItems,
  );
  const backgroundUrl = frame.background.mediaId
    ? (media.urls[frame.background.mediaId] ?? null)
    : null;
  const allAudioClips = useMemo(
    () =>
      state.composition.tracks
        .filter((track) => track.visible && track.kind === "audio")
        .flatMap((track) => track.clips)
        .filter((clip): clip is AudioClip => clip.type === "audio"),
    [state.composition.tracks],
  );

  const hasTimelineContent =
    project.mediaItems.length > 0 ||
    state.composition.tracks.some((track) => track.clips.length > 0);

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ containerType: "size" }}
      aria-label="Composition preview"
    >
      <div
        className="absolute inset-0"
        style={{
          // Without media, always use the solid color — never a hard-coded black plate.
          background:
            frame.background.type === "solid" || !frame.background.mediaId
              ? frame.background.color
              : "black",
          opacity:
            frame.background.type === "solid" || !frame.background.mediaId
              ? frame.background.opacity / 100
              : 1,
        }}
      />
      <BackgroundMedia
        background={frame.background}
        url={backgroundUrl}
        isPlaying={state.isPlaying}
        timeMs={state.playheadMs}
        playbackSpeed={state.playbackSpeed}
        onMediaError={onMediaError}
      />
      <VisualLayers
        frame={frame}
        urls={media.urls}
        isPlaying={state.isPlaying}
        playbackSpeed={state.playbackSpeed}
        onMediaError={onMediaError}
      />
      <ShapeLayer frame={frame} />
      <TextLayer frame={frame} />
      {frame.logos.map((logo) => (
        <LogoLayer
          key={logo.clip.id}
          layer={logo}
          url={media.urls[logo.clip.mediaId] ?? null}
          onMediaError={onMediaError}
        />
      ))}
      <WatermarkLayers
        layers={frame.watermarks}
        urls={media.urls}
        onMediaError={onMediaError}
      />
      {allAudioClips.map((clip) => (
        <AudioClipPlayer
          key={clip.id}
          clip={clip}
          url={media.urls[clip.mediaId] ?? null}
          playheadMs={state.playheadMs}
          isPlaying={state.isPlaying}
          playbackSpeed={state.playbackSpeed}
          onMediaError={onMediaError}
        />
      ))}
      {!hasTimelineContent ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="pointer-events-auto max-w-sm rounded-lg border border-border bg-surface-1/95 p-4 text-center shadow-lg">
            <p className="text-sm font-medium text-text-primary">Start your edit</p>
            <p className="mt-1 text-xs text-text-muted">
              Import media from the Media Library, then drag clips onto the timeline. Preview and
              export share the same composition model.
            </p>
            <button
              type="button"
              className="mt-3 inline-flex h-9 items-center justify-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground"
              onClick={() => dispatch({ type: "SELECT_TOOL", tool: "media" })}
            >
              Open Media Library
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function WatermarkLayers({
  layers,
  urls,
  onMediaError,
}: {
  layers: EvaluatedWatermarkLayer[];
  urls: Record<string, string>;
  onMediaError?: (message: string) => void;
}) {
  const { state, dispatch, updateComposition } = useEditor();
  const containerRef = useRef<HTMLDivElement>(null);
  const watermarkTrackLocked =
    state.composition.tracks.find((t) => t.kind === "watermark")?.locked ?? false;

  const startDrag = (
    event: React.PointerEvent<HTMLElement>,
    layer: EvaluatedWatermarkLayer,
    mode: "move" | "resize",
  ) => {
    const clip = layer.clip;
    if (watermarkTrackLocked || clip.locked) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    dispatch({ type: "SELECT_CLIP", trackId: clip.trackId, clipId: clip.id });
    dispatch({ type: "SELECT_TOOL", tool: "watermark" });

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startCenterXPercent = layer.box.xPercent + layer.box.widthPercent / 2 - 50;
    const startCenterYPercent = layer.box.yPercent + layer.box.heightPercent / 2 - 50;
    const startScale = clip.transform.scale;
    const startWidthPercent = clip.widthPercent;
    const startHeightPercent = clip.heightPercent;

    const handleMove = (moveEvent: PointerEvent) => {
      const dxPercent = ((moveEvent.clientX - startX) / Math.max(1, rect.width)) * 100;
      const dyPercent = ((moveEvent.clientY - startY) / Math.max(1, rect.height)) * 100;

      if (mode === "move") {
        const nextX = Math.max(-95, Math.min(95, Number((startCenterXPercent + dxPercent).toFixed(1))));
        const nextY = Math.max(-95, Math.min(95, Number((startCenterYPercent + dyPercent).toFixed(1))));
        updateComposition(
          (current) =>
            updateClip<WatermarkClip>(current, clip.id, {
              positionMode: "custom",
              transform: { ...clip.transform, x: nextX, y: nextY },
            }),
          `wm-${clip.id}-drag`,
        );
      } else if (clip.preserveAspectRatio) {
        const nextScale = Math.max(
          10,
          Math.min(400, Math.round(startScale + dxPercent * 2)),
        );
        updateComposition(
          (current) =>
            updateClip<WatermarkClip>(current, clip.id, {
              transform: { ...clip.transform, scale: nextScale },
            }),
          `wm-${clip.id}-resize`,
        );
      } else {
        const nextW = Math.max(2, Math.min(100, Number((startWidthPercent + dxPercent).toFixed(1))));
        const nextH = Math.max(2, Math.min(100, Number((startHeightPercent + dyPercent).toFixed(1))));
        updateComposition(
          (current) =>
            updateClip<WatermarkClip>(current, clip.id, {
              widthPercent: nextW,
              heightPercent: nextH,
            }),
          `wm-${clip.id}-resize`,
        );
      }
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0">
      {layers.map((layer) => {
        const { clip, box } = layer;
        const selected = state.selectedClipIds.includes(clip.id);
        const locked = watermarkTrackLocked || clip.locked;
        const url = clip.mediaId ? (urls[clip.mediaId] ?? null) : null;
        const opacity = Math.max(0, Math.min(1, clip.transform.opacity / 100));

        return (
          <div
            key={clip.id}
            role="group"
            aria-label={`Watermark ${clip.label}`}
            data-watermark-id={clip.id}
            onPointerDown={(event) => startDrag(event, layer, "move")}
            onClick={(event) => {
              event.stopPropagation();
              dispatch({ type: "SELECT_CLIP", trackId: clip.trackId, clipId: clip.id });
              dispatch({ type: "SELECT_TOOL", tool: "watermark" });
            }}
            className={
              "pointer-events-auto absolute select-none " +
              (locked ? "cursor-default" : "cursor-move") +
              (selected ? " ring-2 ring-primary ring-offset-1 ring-offset-transparent" : "")
            }
            style={{
              left: `${box.xPercent}%`,
              top: `${box.yPercent}%`,
              width: `${box.widthPercent}%`,
              height: `${box.heightPercent}%`,
              opacity,
              mixBlendMode: clip.blendMode,
              transform: `rotate(${clip.transform.rotation}deg) scaleX(${clip.transform.flipX ? -1 : 1}) scaleY(${clip.transform.flipY ? -1 : 1})`,
              transformOrigin: "center",
            }}
          >
            {clip.watermarkKind === "text" ? (
              <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-2">
                {clip.textBackgroundColor ? (
                  <div
                    className="pointer-events-none absolute inset-0 rounded"
                    style={{
                      backgroundColor: clip.textBackgroundColor,
                      opacity: clip.textBackgroundOpacity / 100,
                    }}
                  />
                ) : null}
                <div
                  className="relative flex w-full items-center"
                  style={{
                    color: clip.color,
                    fontFamily: clip.fontFamily,
                    fontWeight: clip.fontWeight,
                    fontSize: `${((clip.fontSize / 1920) * (clip.transform.scale / 100)) * 100}cqw`,
                    textAlign: clip.align,
                    justifyContent:
                      clip.align === "left"
                        ? "flex-start"
                        : clip.align === "right"
                          ? "flex-end"
                          : "center",
                    WebkitTextStroke:
                      clip.textOutlineWidth > 0 && clip.textOutlineColor
                        ? `${clip.textOutlineWidth}px ${clip.textOutlineColor}`
                        : undefined,
                  }}
                >
                  <span className="whitespace-pre-wrap leading-tight">{clip.text}</span>
                </div>
              </div>
            ) : url ? (
              <img
                src={url}
                alt={clip.label}
                draggable={false}
                onError={() => onMediaError?.(`Failed to load watermark "${clip.label}".`)}
                className="h-full w-full"
                style={{ objectFit: clip.preserveAspectRatio ? "contain" : "fill" }}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-warning bg-black/50 px-1 text-center text-[10px] text-warning">
                Missing watermark
              </div>
            )}

            {selected && !locked ? (
              <button
                type="button"
                aria-label={`Resize watermark ${clip.label}`}
                onPointerDown={(event) => startDrag(event, layer, "resize")}
                className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-sm border border-primary-foreground bg-primary"
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function PreviewStage({
  project,
  aspectRatio,
}: {
  project: StudioProject;
  aspectRatio: number;
}) {
  return (
    <div className="flex min-h-[12rem] min-w-0 flex-1 flex-col bg-background sm:min-h-[16rem]">
      <PreviewControls project={project} aspectRatio={aspectRatio} />
    </div>
  );
}
