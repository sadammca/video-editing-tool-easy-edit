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
import { stepFrameMs } from "@/lib/composition/time";
import {
  findImageClipAt,
  findVideoClipAt,
  sortedClips,
  updateClip,
} from "@/lib/composition/timeline";
import { formatTimecode } from "@/lib/utilities/format";
import { VideoSectionTrim } from "./video-section-trim";
import type {
  AudioClip,
  BackgroundSettings,
  CompositionTransform,
  EvaluatedFrame,
  EvaluatedImageLayer,
  EvaluatedLogoLayer,
  EvaluatedShapeLayer,
  EvaluatedVideoLayer,
  EvaluatedWatermarkLayer,
  FitMode,
  ImageClip,
  LogoAlignment,
  LogoClip,
  ProjectComposition,
  ShapeClip,
  VideoClip,
  WatermarkClip,
} from "@/types/composition";

function objectFit(fit: FitMode): React.CSSProperties["objectFit"] {
  return fit === "contain" ? "contain" : "cover";
}

function transformStyle(
  transform: CompositionTransform,
  extra: { x?: number; y?: number; scale?: number; opacity?: number } = {},
): React.CSSProperties {
  const scale = (transform.scale / 100) * (extra.scale ?? 1);
  return {
    transform: `translate(${transform.x + (extra.x ?? 0)}%, ${transform.y + (extra.y ?? 0)}%) scale(${scale}) rotate(${transform.rotation}deg) scaleX(${transform.flipX ? -1 : 1}) scaleY(${transform.flipY ? -1 : 1})`,
    opacity: Math.max(0, Math.min(1, (transform.opacity / 100) * (extra.opacity ?? 1))),
  };
}

function collectNeededMediaIds(composition: ProjectComposition, timeMs: number): string[] {
  const ids = new Set<string>();
  if (composition.background.type !== "solid" && composition.background.mediaId) {
    ids.add(composition.background.mediaId);
  }
  const videoTrack = composition.tracks.find((track) => track.kind === "video");
  if (videoTrack && videoTrack.visible) {
    const videos = sortedClips(videoTrack).filter(
      (clip): clip is VideoClip => clip.type === "video" && clip.visible,
    );
    const activeVideo = findVideoClipAt(composition, timeMs);
    if (activeVideo) {
      ids.add(activeVideo.clip.mediaId);
      const idx = videos.findIndex((clip) => clip.id === activeVideo.clip.id);
      if (idx >= 0 && videos[idx + 1]) {
        ids.add(videos[idx + 1]!.mediaId);
      }
    } else if (videos[0]) {
      ids.add(videos[0].mediaId);
    }
  }
  const imageTrack = composition.tracks.find((track) => track.kind === "image");
  if (imageTrack && imageTrack.visible) {
    const images = sortedClips(imageTrack).filter(
      (clip): clip is ImageClip => clip.type === "image",
    );
    const active = findImageClipAt(composition, timeMs);
    if (active) {
      ids.add(active.clip.mediaId);
      if (active.previous) {
        ids.add(active.previous.mediaId);
      }
      const idx = images.findIndex((clip) => clip.id === active.clip.id);
      if (idx >= 0 && images[idx + 1]) {
        ids.add(images[idx + 1]!.mediaId);
      }
    } else if (images[0]) {
      ids.add(images[0].mediaId);
    }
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

function VideoLayer({
  layer,
  url,
  isPlaying,
  playbackSpeed,
  onMediaError,
}: {
  layer: EvaluatedVideoLayer;
  url: string | null;
  isPlaying: boolean;
  playbackSpeed: number;
  onMediaError?: (message: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const blurVideoRef = useRef<HTMLVideoElement>(null);
  const minSec = layer.clip.sourceInMs / 1000;
  const maxSec = layer.clip.sourceOutMs / 1000;
  const targetSec = Math.max(minSec, Math.min(maxSec, layer.sourceTimeMs / 1000));
  const effectiveRate = Math.max(0.25, Math.min(4, playbackSpeed * layer.clip.playbackSpeed));

  useEffect(() => {
    const sync = (video: HTMLVideoElement | null, isForeground: boolean) => {
      if (!video || !url) return;
      if (Math.abs(video.currentTime - targetSec) > 0.25) {
        video.currentTime = targetSec;
      }
      video.playbackRate = effectiveRate;
      if (isForeground) {
        video.muted = layer.audioGain === 0;
        video.volume = Math.max(0, Math.min(1, layer.audioGain));
      } else {
        video.muted = true;
      }
      if (isPlaying) {
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    };
    sync(videoRef.current, true);
    sync(blurVideoRef.current, false);
  }, [effectiveRate, isPlaying, layer.audioGain, targetSec, url]);

  if (!url) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs text-white">
        Missing video: {layer.clip.label}
      </div>
    );
  }

  if (layer.blurBackground) {
    return (
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ opacity: Math.max(0, Math.min(1, layer.transform.opacity / 100)) }}
      >
        <video
          ref={blurVideoRef}
          src={url}
          muted
          playsInline
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
        />
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ ...transformStyle(layer.transform), opacity: 1 }}
        >
          <video
            ref={videoRef}
            src={url}
            playsInline
            onError={() => onMediaError?.(`Failed to decode video "${layer.clip.label}".`)}
            className="absolute inset-0 h-full w-full object-contain"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden" style={transformStyle(layer.transform)}>
      <video
        ref={videoRef}
        src={url}
        playsInline
        onError={() => onMediaError?.(`Failed to decode video "${layer.clip.label}".`)}
        className="absolute inset-0 h-full w-full"
        style={{ objectFit: objectFit(layer.fit) }}
      />
    </div>
  );
}

function ImageLayer({
  layer,
  url,
  extra,
  hidden,
  onMediaError,
}: {
  layer: EvaluatedImageLayer;
  url: string | null;
  extra?: { x?: number; y?: number; scale?: number; opacity?: number };
  hidden?: boolean;
  onMediaError?: (message: string) => void;
}) {
  if (hidden) {
    return null;
  }
  if (!url) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs text-white">
        Missing image: {layer.clip.label}
      </div>
    );
  }

  if (layer.blurBackground) {
    const layerOpacity = Math.max(
      0,
      Math.min(1, (layer.transform.opacity / 100) * (extra?.opacity ?? 1)),
    );
    return (
      <div className="absolute inset-0 overflow-hidden" style={{ opacity: layerOpacity }}>
        <img
          src={url}
          alt=""
          aria-hidden
          draggable={false}
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
        />
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ ...transformStyle(layer.transform, extra), opacity: 1 }}
        >
          <img
            src={url}
            alt={layer.clip.label}
            draggable={false}
            onError={() => onMediaError?.(`Failed to decode image "${layer.clip.label}".`)}
            className="absolute inset-0 h-full w-full object-contain"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden" style={transformStyle(layer.transform, extra)}>
      <img
        src={url}
        alt={layer.clip.label}
        draggable={false}
        onError={() => onMediaError?.(`Failed to decode image "${layer.clip.label}".`)}
        className="absolute inset-0 h-full w-full"
        style={{ objectFit: objectFit(layer.fit) }}
      />
    </div>
  );
}

function TransitionLayers({
  frame,
  urls,
  onMediaError,
}: {
  frame: EvaluatedFrame;
  urls: Record<string, string>;
  onMediaError?: (message: string) => void;
}) {
  const transition = frame.transition;
  if (!frame.image) {
    return null;
  }
  if (!transition || transition.type === "none") {
    return (
      <ImageLayer
        layer={frame.image}
        url={urls[frame.image.mediaId] ?? null}
        onMediaError={onMediaError}
      />
    );
  }

  const progress = Math.max(0, Math.min(1, transition.progress));
  const fromLayer: EvaluatedImageLayer | null =
    transition.fromClip && transition.fromMediaId
      ? {
          clip: transition.fromClip,
          mediaId: transition.fromMediaId,
          transform: transition.fromTransform ?? transition.fromClip.transform,
          fit: transition.fromClip.transform.fit,
          blurBackground: transition.fromClip.transform.fit === "blur",
        }
      : null;

  if (transition.type === "fade" || transition.type === "crossfade") {
    return (
      <>
        {fromLayer ? (
          <ImageLayer
            layer={fromLayer}
            url={urls[fromLayer.mediaId] ?? null}
            extra={{ opacity: 1 - progress }}
            onMediaError={onMediaError}
          />
        ) : null}
        <ImageLayer
          layer={frame.image}
          url={urls[frame.image.mediaId] ?? null}
          onMediaError={onMediaError}
        />
      </>
    );
  }

  if (transition.type === "slide-left" || transition.type === "slide-right") {
    const direction = transition.type === "slide-left" ? -1 : 1;
    return (
      <>
        {fromLayer ? (
          <ImageLayer
            layer={fromLayer}
            url={urls[fromLayer.mediaId] ?? null}
            extra={{ x: progress * 100 * direction }}
            onMediaError={onMediaError}
          />
        ) : null}
        <ImageLayer
          layer={frame.image}
          url={urls[frame.image.mediaId] ?? null}
          extra={{ x: -100 * direction * (1 - progress) }}
          onMediaError={onMediaError}
        />
      </>
    );
  }

  if (transition.type === "zoom") {
    return (
      <>
        {fromLayer ? (
          <ImageLayer
            layer={fromLayer}
            url={urls[fromLayer.mediaId] ?? null}
            extra={{ scale: 1 - progress * 0.2, opacity: 1 - progress }}
            onMediaError={onMediaError}
          />
        ) : null}
        <ImageLayer
          layer={frame.image}
          url={urls[frame.image.mediaId] ?? null}
          extra={{ scale: 0.8 + progress * 0.2, opacity: fromLayer ? 1 : progress }}
          onMediaError={onMediaError}
        />
      </>
    );
  }

  return (
    <ImageLayer
      layer={frame.image}
      url={urls[frame.image.mediaId] ?? null}
      onMediaError={onMediaError}
    />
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
      if (Math.abs(video.currentTime - targetSeconds) > 0.35) {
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
    dragRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: centerX,
      startY: centerY,
      limitX: Math.max(0, 50 - (rect.width / canvasWidth) * 50),
      limitY: Math.max(0, 50 - (rect.height / canvasHeight) * 50),
      canvasWidth,
      canvasHeight,
    };
    element.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const dx = ((event.clientX - drag.startClientX) / drag.canvasWidth) * 100;
    const dy = ((event.clientY - drag.startClientY) / drag.canvasHeight) * 100;
    const x = Number(clampNumber(drag.startX + dx, -drag.limitX, drag.limitX).toFixed(2));
    const y = Number(clampNumber(drag.startY + dy, -drag.limitY, drag.limitY).toFixed(2));
    updateComposition(
      (current) =>
        updateClip<LogoClip>(current, clip.id, {
          positionMode: "custom",
          transform: { ...clip.transform, x, y },
        }),
      `logo-${clip.id}-drag`,
    );
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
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
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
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

function TextLayer({ frame }: { frame: EvaluatedFrame }) {
  return (
    <>
      {frame.text.map(({ clip, transform }) => {
        const scale = transform.scale / 100;
        return (
          <div
            key={clip.id}
            className="pointer-events-none absolute w-[88%] whitespace-pre-wrap"
            style={{
              left: `${50 + transform.x}%`,
              top: `${50 + transform.y}%`,
              transform: `translate(-50%, -50%) scale(${scale}) rotate(${transform.rotation}deg) scaleX(${transform.flipX ? -1 : 1}) scaleY(${transform.flipY ? -1 : 1})`,
              opacity: Math.max(0, Math.min(1, transform.opacity / 100)),
              color: clip.color,
              fontFamily: clip.fontFamily,
              fontWeight: clip.fontWeight,
              fontSize: `${(clip.fontSize / 1920) * 100}cqw`,
              textAlign: clip.align,
              lineHeight: 1.18,
              textShadow: "0 2px 18px rgba(0,0,0,0.35)",
              transformOrigin: "center",
            }}
          >
            {clip.text}
          </div>
        );
      })}
    </>
  );
}

interface ShapeDragState {
  mode: "move" | "resize";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startScale: number;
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
  const isCircle = clip.shape === "circle";

  const select = () => {
    dispatch({ type: "SELECT_CLIP", trackId: clip.trackId, clipId: clip.id });
    dispatch({ type: "SELECT_TOOL", tool: "text" });
  };

  const beginDrag = (event: React.PointerEvent<HTMLElement>, mode: "move" | "resize") => {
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
    dragRef.current = {
      mode,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: clip.transform.x,
      startY: clip.transform.y,
      startScale: clip.transform.scale,
      centerClientX: rect.left + rect.width / 2,
      centerClientY: rect.top + rect.height / 2,
      canvasWidth: Math.max(1, canvasRect.width),
      canvasHeight: Math.max(1, canvasRect.height),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (drag.mode === "move") {
      const dx = ((event.clientX - drag.startClientX) / drag.canvasWidth) * 100;
      const dy = ((event.clientY - drag.startClientY) / drag.canvasHeight) * 100;
      // Keep the shape centre on the canvas so it can always be grabbed again.
      const x = Number(clampNumber(drag.startX + dx, -50, 50).toFixed(2));
      const y = Number(clampNumber(drag.startY + dy, -50, 50).toFixed(2));
      updateComposition(
        (current) =>
          updateClip<ShapeClip>(current, clip.id, {
            transform: { ...clip.transform, x, y },
          }),
        `shape-${clip.id}-drag`,
      );
      return;
    }
    const startDistance = Math.hypot(
      drag.startClientX - drag.centerClientX,
      drag.startClientY - drag.centerClientY,
    );
    const distance = Math.hypot(
      event.clientX - drag.centerClientX,
      event.clientY - drag.centerClientY,
    );
    const scale = Math.round(
      clampNumber(drag.startScale * (distance / Math.max(1, startDistance)), 2, 400),
    );
    updateComposition(
      (current) =>
        updateClip<ShapeClip>(current, clip.id, {
          transform: { ...clip.transform, scale },
        }),
      `shape-${clip.id}-resize`,
    );
  };

  const endDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    setDragging(false);
  };

  const borderWidth = `${(clip.strokeWidth / 1920) * 100}cqw`;

  return (
    <div
      ref={wrapperRef}
      role="group"
      aria-label={`${clip.label} shape`}
      data-shape-id={clip.id}
      onPointerDown={(event) => beginDrag(event, "move")}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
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
        aspectRatio: isCircle ? "1 / 1" : "1 / 0.62",
        transform: `translate(-50%, -50%) rotate(${transform.rotation}deg) scaleX(${transform.flipX ? -1 : 1}) scaleY(${transform.flipY ? -1 : 1})`,
      }}
    >
      <div
        className="pointer-events-none h-full w-full"
        style={{
          background: clip.fill ?? "transparent",
          border: clip.strokeWidth > 0 ? `${borderWidth} solid ${clip.stroke}` : "none",
          borderRadius: isCircle ? "9999px" : "0",
          opacity: Math.max(0, Math.min(1, transform.opacity / 100)),
        }}
      />
      {selected && !locked ? (
        <button
          type="button"
          aria-label={`Resize ${clip.label}`}
          onPointerDown={(event) => beginDrag(event, "resize")}
          className="absolute -bottom-2 -right-2 h-3.5 w-3.5 cursor-nwse-resize touch-none rounded-sm border border-primary-foreground bg-primary"
        />
      ) : null}
    </div>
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
    if (Math.abs(audio.currentTime - expected) > 0.3) {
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
  const reportMediaError = useCallback((message: string) => {
    setPlaybackError(message);
  }, []);

  const selectedVideo =
    selectedClip?.type === "video" ? (selectedClip as VideoClip) : null;
  const selectedVideoMedia = selectedVideo
    ? (project.mediaItems.find((item) => item.id === selectedVideo.mediaId) ?? null)
    : null;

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
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-background p-4">
        <div
          className="relative max-h-full w-full max-w-4xl overflow-hidden rounded-lg border border-border bg-black shadow-lg transition-transform"
          style={{
            aspectRatio: String(aspectRatio),
            transform: previewZoom === 100 ? undefined : `scale(${previewZoom / 100})`,
            transformOrigin: "center",
          }}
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
          <div className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-1 font-mono text-[11px] text-white">
            {formatTimecode(state.playheadMs)} / {formatTimecode(state.durationMs)}
          </div>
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

      <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-center gap-3 border-t border-border bg-surface-1 px-4 py-2">
        <Button
          size="icon"
          variant="ghost"
          onClick={() => dispatch({ type: "SET_PLAYHEAD", playheadMs: 0 })}
          aria-label="Jump to start"
        >
          <SkipBack className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="ghost"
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
          onClick={() =>
            dispatch({ type: "SET_PLAYHEAD", playheadMs: state.durationMs })
          }
          aria-label="Jump to end"
        >
          <SkipForward className="h-4 w-4" aria-hidden />
        </Button>
        <span className="font-mono text-xs text-text-secondary">
          {formatTimecode(state.playheadMs)} / {formatTimecode(state.durationMs)}
        </span>
        <Slider
          className="mx-2 w-40"
          min={0}
          max={Math.max(1, state.durationMs)}
          step={10}
          value={[state.playheadMs]}
          onValueChange={(value) =>
            dispatch({ type: "SET_PLAYHEAD", playheadMs: value[0] ?? 0 })
          }
          aria-label="Preview playhead"
        />
        <label className="flex items-center gap-1 text-[11px] text-text-muted">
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
        <div className="ml-2 flex items-center gap-2">
          <ZoomIn className="h-3.5 w-3.5 text-text-muted" aria-hidden />
          <Slider
            className="w-24"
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
        <Button variant="ghost" size="sm" onClick={() => setPreviewZoom(100)}>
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
  const { state } = useEditor();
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

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ containerType: "size" }}
      aria-label="Composition preview"
    >
      <div
        className="absolute inset-0"
        style={{
          background: frame.background.type === "solid" ? frame.background.color : "black",
          opacity: frame.background.type === "solid" ? frame.background.opacity / 100 : 1,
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
      {frame.background.type !== "solid" && frame.background.mediaId && !backgroundUrl ? (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-white/80">
          Background media is not available.
        </div>
      ) : null}
      <TransitionLayers frame={frame} urls={media.urls} onMediaError={onMediaError} />
      {frame.video ? (
        <VideoLayer
          layer={frame.video}
          url={media.urls[frame.video.mediaId] ?? null}
          isPlaying={state.isPlaying}
          playbackSpeed={state.playbackSpeed}
          onMediaError={onMediaError}
        />
      ) : null}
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
    <div className="flex min-w-0 flex-1 flex-col bg-background">
      <PreviewControls project={project} aspectRatio={aspectRatio} />
    </div>
  );
}
