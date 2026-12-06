import type { MediaReference } from "@/types";
import type {
  AudioClip,
  CompositionClip,
  CompositionTrack,
  CompositionTransform,
  EvaluatedAudioClip,
  EvaluatedBackdrop,
  EvaluatedFrame,
  EvaluatedImageLayer,
  EvaluatedLogoLayer,
  EvaluatedShapeLayer,
  EvaluatedTextLayer,
  EvaluatedTransition,
  EvaluatedVideoLayer,
  EvaluatedVisualLayer,
  EvaluatedWatermarkLayer,
  ImageClip,
  LayerMask,
  LogoClip,
  ProjectComposition,
  ShapeClip,
  TextClip,
  VideoClip,
  WatermarkClip,
} from "@/types/composition";

import { buildClipChannels, type ChannelOptions, type ClipChannels } from "./channels";
import { evalExpr } from "./expr";
import { timelineToSourceMs } from "./time";
import { endOfClip, sortedClips, timelineDurationMs } from "./timeline";
import {
  BLUR_LEVELS,
  resolveTransitions,
  mainLayerZ,
  trackOrderByClipId,
  visualBaseZ,
  transitionProgressExpr,
  visualClips,
} from "./transitions";
import { computeWatermarkBox } from "./watermark";

export function audioGainAt(clip: AudioClip, timeMs: number): number {
  if (timeMs < clip.startMs || timeMs >= endOfClip(clip)) {
    return 0;
  }
  const local = timeMs - clip.startMs;
  const remaining = endOfClip(clip) - timeMs;
  const fadeIn = clip.fadeInMs <= 0 ? 1 : Math.min(1, local / clip.fadeInMs);
  const fadeOut = clip.fadeOutMs <= 0 ? 1 : Math.min(1, remaining / clip.fadeOutMs);
  return Math.max(0, Math.min(1, (clip.volume / 100) * fadeIn * fadeOut));
}

function activeOnTrack(track: CompositionTrack, timeMs: number): CompositionClip[] {
  if (!track.visible) {
    return [];
  }
  return track.clips.filter((clip) => {
    if (clip.type === "watermark") {
      if (!clip.visible) {
        return false;
      }
      if (clip.applyToEntireVideo) {
        return true;
      }
    }
    return timeMs >= clip.startMs && timeMs < endOfClip(clip);
  });
}

function logoVisible(
  logo: LogoClip,
  image: ImageClip | null,
  timeMs: number,
): boolean {
  if (timeMs < logo.startMs || timeMs >= endOfClip(logo)) {
    return false;
  }
  if (!image) {
    return logo.applyToAllScenes || logo.sceneClipIds.length === 0;
  }
  if (logo.applyToAllScenes) {
    return true;
  }
  return logo.sceneClipIds.includes(image.id);
}


const channelCache = new WeakMap<ImageClip | VideoClip, Map<string, ClipChannels>>();

/** Channels for a clip, cached per clip object so playback does not rebuild the trees. */
export function getClipChannels(
  clip: ImageClip | VideoClip,
  options: ChannelOptions,
): ClipChannels {
  const spec = options.role === "main" ? options.incoming : options.leaving;
  const key = `${options.role}|${spec ? `${spec.type}:${spec.direction}:${spec.easing}:${spec.durationMs}` : "-"}`;
  let perClip = channelCache.get(clip);
  if (!perClip) {
    perClip = new Map();
    channelCache.set(clip, perClip);
  }
  let channels = perClip.get(key);
  if (!channels) {
    channels = buildClipChannels(clip, options);
    perClip.set(key, channels);
  }
  return channels;
}

function layerTransform(layer: EvaluatedVisualLayer): CompositionTransform {
  return {
    x: layer.state.x,
    y: layer.state.y,
    scale: layer.state.scaleX * 100,
    rotation: layer.state.rotation,
    opacity: layer.state.opacity * 100,
    flipX: layer.flipX,
    flipY: layer.flipY,
    fit: layer.fit,
  };
}

function evaluateMask(channels: ClipChannels, tSec: number): LayerMask | null {
  const mask = channels.mask;
  if (!mask) return null;
  const progress = Math.max(0, Math.min(1, evalExpr(mask.progress, tSec)));
  if (mask.kind === "wipe") {
    const direction = (["left", "right", "up", "down"] as const).find((item) => item === mask.direction) ?? "right";
    return { kind: "wipe", direction, progress };
  }
  return { kind: "circle", direction: mask.direction === "close" ? "close" : "open", progress };
}

function toLayer(
  clip: ImageClip | VideoClip,
  channels: ClipChannels,
  input: {
    role: "main" | "outgoing";
    hold: boolean;
    /** Seconds fed to the channel expressions. */
    tSec: number;
    localTimeMs: number;
    sourceTimeMs: number;
    audioGain: number;
    z: number;
  },
): EvaluatedVisualLayer {
  const { tSec } = input;
  return {
    key: `${input.role}:${clip.id}`,
    clip,
    kind: clip.type,
    mediaId: clip.mediaId,
    role: input.role,
    hold: input.hold,
    localTimeMs: input.localTimeMs,
    sourceTimeMs: input.sourceTimeMs,
    audioGain: input.audioGain,
    state: {
      x: evalExpr(channels.x, tSec),
      y: evalExpr(channels.y, tSec),
      scaleX: evalExpr(channels.scaleX, tSec),
      scaleY: evalExpr(channels.scaleY, tSec),
      rotation: evalExpr(channels.rotation, tSec),
      opacity: evalExpr(channels.opacity, tSec),
    },
    blurLevel: Math.round(Math.max(0, Math.min(1, evalExpr(channels.blur, tSec))) * BLUR_LEVELS),
    mask: evaluateMask(channels, tSec),
    flipX: clip.transform.flipX,
    flipY: clip.transform.flipY,
    fit: clip.transform.fit,
    blurBackground: clip.transform.fit === "blur",
    z: input.z,
  };
}

/**
 * Resolve every image and video layer at `timeMs`, bottom first: held outgoing clips of
 * running transitions, then the clips that are playing. Preview and export both derive
 * from the same channel expressions, so they agree on every frame.
 */
export function evaluateVisualLayers(
  composition: ProjectComposition,
  timeMs: number,
): {
  layers: EvaluatedVisualLayer[];
  backdrops: EvaluatedBackdrop[];
  transition: EvaluatedTransition | null;
} {
  const clips = visualClips(composition);
  const resolved = resolveTransitions(composition);
  const orderByClip = trackOrderByClipId(composition);
  const frameMs = 1000 / composition.settings.frameRate;
  const layers: EvaluatedVisualLayer[] = [];
  const backdrops: EvaluatedBackdrop[] = [];
  let transition: EvaluatedTransition | null = null;

  for (const item of resolved) {
    const holdFrom = endOfClip(item.fromClip);
    const until = item.startMs + item.durationMs;
    if (timeMs < holdFrom || timeMs >= until) continue;
    const channels = getClipChannels(item.toClip, { role: "main", incoming: item });
    const outgoing = getClipChannels(item.fromClip, { role: "outgoing", leaving: item });
    const tSec = (timeMs - item.startMs) / 1000;
    const toOrder = orderByClip.get(item.toClip.id) ?? 0;
    const z = visualBaseZ(item.toClip, toOrder) - 1;
    layers.push(
      toLayer(item.fromClip, outgoing, {
        role: "outgoing",
        hold: true,
        tSec,
        localTimeMs: item.fromClip.durationMs,
        sourceTimeMs:
          item.fromClip.type === "video"
            ? timelineToSourceMs(item.fromClip, Math.max(item.fromClip.startMs, holdFrom - frameMs))
            : 0,
        audioGain: 0,
        z,
      }),
    );
    if (channels.backdrop && timeMs >= item.startMs) {
      backdrops.push({ color: channels.backdrop, z: z - 1 });
    }
  }

  for (const clip of clips) {
    if (timeMs < clip.startMs || timeMs >= endOfClip(clip)) continue;
    const localTimeMs = timeMs - clip.startMs;
    const incoming =
      resolved.find((item) => item.toClip.id === clip.id && localTimeMs < item.durationMs) ?? null;
    const channels = getClipChannels(clip, { role: "main", incoming });
    const audioGain =
      clip.type === "video"
        ? clip.muted || !clip.audioEnabled || clip.hasAudioStream === false
          ? 0
          : Math.max(0, Math.min(1, clip.volume / 100))
        : 0;
    layers.push(
      toLayer(clip, channels, {
        role: "main",
        hold: false,
        tSec: localTimeMs / 1000,
        localTimeMs,
        sourceTimeMs: clip.type === "video" ? timelineToSourceMs(clip, timeMs) : 0,
        audioGain,
        z: mainLayerZ(clip, orderByClip.get(clip.id) ?? 0),
      }),
    );
    if (incoming && !transition) {
      transition = {
        type: incoming.type,
        progress: Math.max(
          0,
          Math.min(1, evalExpr(transitionProgressExpr(incoming), localTimeMs / 1000)),
        ),
        direction: incoming.direction,
        fromClip: incoming.fromClip,
        fromMediaId: incoming.fromClip.mediaId,
        fromTransform: null,
      };
    }
  }

  layers.sort((a, b) => a.z - b.z);
  backdrops.sort((a, b) => a.z - b.z);
  return { layers, backdrops, transition };
}

export function evaluateComposition(
  composition: ProjectComposition,
  requestedTimeMs: number,
  mediaItems: readonly MediaReference[] = [],
): EvaluatedFrame {
  const durationMs = timelineDurationMs(composition);
  const timeMs = Math.max(0, Math.min(requestedTimeMs, Math.max(0, durationMs - 1)));
  const mediaById = new Map(mediaItems.map((item) => [item.id, item]));
  const { layers, backdrops, transition } = evaluateVisualLayers(composition, timeMs);
  const mainImage = layers.find((layer) => layer.role === "main" && layer.kind === "image") ?? null;
  const mainVideo = layers.find((layer) => layer.role === "main" && layer.kind === "video") ?? null;
  const image = (mainImage?.clip as ImageClip | undefined) ?? null;
  const videoLayer: EvaluatedVideoLayer | null = mainVideo
    ? {
        clip: mainVideo.clip as VideoClip,
        mediaId: mainVideo.mediaId,
        sourceTimeMs: mainVideo.sourceTimeMs,
        audioGain: mainVideo.audioGain,
        transform: layerTransform(mainVideo),
        fit: mainVideo.fit,
        blurBackground: mainVideo.blurBackground,
      }
    : null;
  const imageLayer: EvaluatedImageLayer | null = mainImage
    ? {
        clip: mainImage.clip as ImageClip,
        mediaId: mainImage.mediaId,
        transform: layerTransform(mainImage),
        fit: mainImage.fit,
        blurBackground: mainImage.blurBackground,
      }
    : null;

  const text: EvaluatedTextLayer[] = [];
  const shapes: EvaluatedShapeLayer[] = [];
  const logos: EvaluatedLogoLayer[] = [];
  const watermarks: EvaluatedWatermarkLayer[] = [];
  const audio: EvaluatedAudioClip[] = [];

  for (const track of composition.tracks) {
    if (!track.visible) {
      continue;
    }
    for (const clip of activeOnTrack(track, timeMs)) {
      if (clip.type === "text") {
        text.push({
          clip: clip as TextClip,
          transform: { ...(clip as TextClip).transform },
        });
      } else if (clip.type === "shape") {
        shapes.push({
          clip: clip as ShapeClip,
          transform: { ...(clip as ShapeClip).transform },
        });
      } else if (clip.type === "logo") {
        if (logoVisible(clip as LogoClip, image, timeMs)) {
          logos.push({
            clip: clip as LogoClip,
            transform: { ...(clip as LogoClip).transform },
          });
        }
      } else if (clip.type === "watermark") {
        const wm = clip as WatermarkClip;
        const ref = wm.mediaId ? mediaById.get(wm.mediaId) : undefined;
        const aspect = ref?.metadata.aspectRatio ?? null;
        watermarks.push({
          clip: wm,
          transform: { ...wm.transform },
          box: computeWatermarkBox(
            wm,
            composition.settings.width,
            composition.settings.height,
            aspect,
          ),
        });
      } else if (clip.type === "audio") {
        audio.push({
          clip: clip as AudioClip,
          gain: audioGainAt(clip as AudioClip, timeMs),
        });
      }
    }
  }

  return {
    timeMs,
    durationMs,
    background: { ...composition.background },
    layers,
    backdrops,
    video: videoLayer,
    image: imageLayer,
    transition,
    text: text.sort((a, b) => a.clip.layerOrder - b.clip.layerOrder),
    shapes: shapes.sort((a, b) => a.clip.layerOrder - b.clip.layerOrder),
    logos: logos.sort((a, b) => a.clip.layerOrder - b.clip.layerOrder),
    watermarks: watermarks.sort((a, b) => a.clip.layerOrder - b.clip.layerOrder),
    audio,
  };
}

/** All video clips across every video track, ordered by track.order then startMs. */
export function videoClips(composition: ProjectComposition): VideoClip[] {
  const tracks = [...composition.tracks]
    .filter((track) => track.kind === "video")
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const result: VideoClip[] = [];
  for (const track of tracks) {
    for (const clip of sortedClips(track)) {
      if (clip.type === "video") result.push(clip);
    }
  }
  return result;
}

/** All image clips across every image track, ordered by track.order then startMs. */
export function imageClips(composition: ProjectComposition): ImageClip[] {
  const tracks = [...composition.tracks]
    .filter((track) => track.kind === "image")
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const result: ImageClip[] = [];
  for (const track of tracks) {
    for (const clip of sortedClips(track)) {
      if (clip.type === "image") result.push(clip);
    }
  }
  return result;
}
