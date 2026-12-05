import type { MediaReference } from "@/types";
import type {
  AudioClip,
  CompositionClip,
  CompositionTrack,
  CompositionTransform,
  EvaluatedAudioClip,
  EvaluatedFrame,
  EvaluatedImageLayer,
  EvaluatedLogoLayer,
  EvaluatedShapeLayer,
  EvaluatedTextLayer,
  EvaluatedTransition,
  EvaluatedVideoLayer,
  EvaluatedWatermarkLayer,
  ImageClip,
  LogoClip,
  ProjectComposition,
  ShapeClip,
  TextClip,
  TransitionType,
  VideoClip,
  WatermarkClip,
} from "@/types/composition";

import { evaluateImageTransform } from "./animation";
import { timelineToSourceMs } from "./time";
import {
  endOfClip,
  findImageClipAt,
  findVideoClipAt,
  sortedClips,
  timelineDurationMs,
} from "./timeline";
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

function evaluateTransition(
  clip: ImageClip,
  previous: ImageClip | null,
  localTimeMs: number,
): EvaluatedTransition | null {
  if (clip.transition.type === "none" || localTimeMs >= clip.transition.durationMs) {
    return null;
  }
  const duration = Math.max(1, Math.min(clip.transition.durationMs, clip.durationMs));
  return {
    type: clip.transition.type as TransitionType,
    progress: Math.max(0, Math.min(1, localTimeMs / duration)),
    fromClip: previous,
    fromMediaId: previous?.mediaId ?? null,
    fromTransform: previous
      ? evaluateImageTransform(previous, Math.max(0, previous.durationMs - 1))
      : null,
  };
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

function transformWithOpacity(
  transform: CompositionTransform,
  opacityScale = 1,
): CompositionTransform {
  return { ...transform, opacity: transform.opacity * opacityScale };
}

export function evaluateComposition(
  composition: ProjectComposition,
  requestedTimeMs: number,
  mediaItems: readonly MediaReference[] = [],
): EvaluatedFrame {
  const durationMs = timelineDurationMs(composition);
  const timeMs = Math.max(0, Math.min(requestedTimeMs, Math.max(0, durationMs - 1)));
  const foundVideo = findVideoClipAt(composition, timeMs);
  const videoClip = foundVideo?.clip ?? null;
  let videoLayer: EvaluatedVideoLayer | null = null;
  if (videoClip) {
    const audioGain =
      videoClip.muted || !videoClip.audioEnabled || videoClip.hasAudioStream === false
        ? 0
        : Math.max(0, Math.min(1, videoClip.volume / 100));
    videoLayer = {
      clip: videoClip,
      mediaId: videoClip.mediaId,
      sourceTimeMs: timelineToSourceMs(videoClip, timeMs),
      audioGain,
      transform: { ...videoClip.transform },
      fit: videoClip.transform.fit,
      blurBackground: videoClip.transform.fit === "blur",
    };
  }

  const found = findImageClipAt(composition, timeMs);
  const image = found?.clip ?? null;
  const localTimeMs = image ? timeMs - image.startMs : 0;
  const mediaById = new Map(mediaItems.map((item) => [item.id, item]));

  let imageLayer: EvaluatedImageLayer | null = null;
  let transition: EvaluatedTransition | null = null;

  if (image) {
    imageLayer = {
      clip: image,
      mediaId: image.mediaId,
      transform: evaluateImageTransform(image, localTimeMs),
      fit: image.transform.fit,
      blurBackground: image.transform.fit === "blur",
    };
    transition = evaluateTransition(image, found?.previous ?? null, localTimeMs);
    if (transition) {
      imageLayer = {
        ...imageLayer,
        transform: transformWithOpacity(
          imageLayer.transform,
          transition.type === "fade" || transition.type === "crossfade"
            ? transition.progress
            : 1,
        ),
      };
    }
  }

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

export function videoClips(composition: ProjectComposition): VideoClip[] {
  const track = composition.tracks.find((item) => item.kind === "video");
  if (!track) {
    return [];
  }
  return sortedClips(track).filter((clip): clip is VideoClip => clip.type === "video");
}
export function imageClips(composition: ProjectComposition): ImageClip[] {
  const track = composition.tracks.find((item) => item.kind === "image");
  if (!track) {
    return [];
  }
  return sortedClips(track).filter((clip): clip is ImageClip => clip.type === "image");
}
