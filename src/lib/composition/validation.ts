import type { MediaReference } from "@/types";
import type {
  CompositionFrameRate,
  CompositionResolution,
  CompositionValidationIssue,
  CompositionValidationResult,
  ProjectComposition,
} from "@/types/composition";

import {
  TRANSITION_LIBRARY,
  findPreviousVisualClip,
  isInstantTransition,
  validateTransitionFor,
  visualClips,
} from "./transitions";
import { endOfClip, sortedClips, timelineDurationMs, trackAllowsOverlap } from "./timeline";
import {
  isSupportedWatermarkFont,
  isSupportedWatermarkImageExtension,
} from "./watermark";

const EXPORT_FORMATS = new Set(["mp4", "mov", "webm"]);
const RESOLUTIONS = new Set(["720p", "1080p", "1440p", "4k"]);
const FRAME_RATES = new Set([24, 25, 30, 50, 60]);

export function validateComposition(
  composition: ProjectComposition,
  mediaItems: MediaReference[],
): CompositionValidationResult {
  const errors: CompositionValidationIssue[] = [];
  const warnings: CompositionValidationIssue[] = [];
  const mediaById = new Map(mediaItems.map((item) => [item.id, item]));
  const durationMs = timelineDurationMs(composition);

  if (!Number.isFinite(composition.settings.width) || composition.settings.width < 16) {
    errors.push({ code: "invalid-width", message: "Project width is invalid." });
  }
  if (!Number.isFinite(composition.settings.height) || composition.settings.height < 16) {
    errors.push({ code: "invalid-height", message: "Project height is invalid." });
  }
  if (durationMs <= 0) {
    errors.push({
      code: "empty-timeline",
      message: "Add at least one clip before exporting.",
    });
  }

  const transitionTypes = new Set<string>(TRANSITION_LIBRARY.map((item) => item.type));
  const visual = visualClips(composition);

  for (const track of composition.tracks) {
    const sorted = sortedClips(track);
    sorted.forEach((clip, index) => {
      if (!Number.isFinite(clip.startMs) || clip.startMs < 0) {
        errors.push({
          code: "invalid-start",
          message: `“${clip.label}” has an invalid start position.`,
          clipId: clip.id,
        });
      }
      if (!Number.isFinite(clip.durationMs) || clip.durationMs <= 0) {
        errors.push({
          code: "invalid-duration",
          message: `“${clip.label}” has an invalid duration.`,
          clipId: clip.id,
        });
      }
      const previous = sorted[index - 1];
      if (!trackAllowsOverlap(track.kind) && previous && clip.startMs < endOfClip(previous)) {
        errors.push({
          code: "overlapping-clips",
          message: `“${clip.label}” overlaps “${previous.label}”.`,
          clipId: clip.id,
        });
      }
      if (
        clip.type === "video" ||
        clip.type === "image" ||
        clip.type === "audio" ||
        clip.type === "logo"
      ) {
        const media = mediaById.get(clip.mediaId);
        if (!media) {
          errors.push({
            code: "missing-media-reference",
            message: `“${clip.label}” references media that is not in the project.`,
            clipId: clip.id,
          });
        } else if (media.availability === "missing") {
          errors.push({
            code: "missing-media",
            message: `“${clip.label}” is missing on disk. Relink it before exporting.`,
            clipId: clip.id,
          });
        }
        if (clip.type === "video" && media && media.kind !== "video") {
          errors.push({
            code: "wrong-media-kind",
            message: `“${clip.label}” expects a video but the reference is ${media.kind}.`,
            clipId: clip.id,
          });
        }
        if (clip.type === "image" && media && media.kind !== "image") {
          errors.push({
            code: "wrong-media-kind",
            message: `“${clip.label}” expects an image but the reference is ${media.kind}.`,
            clipId: clip.id,
          });
        }
        if (clip.type === "audio" && media && media.kind !== "audio") {
          errors.push({
            code: "wrong-media-kind",
            message: `“${clip.label}” expects audio but the reference is ${media.kind}.`,
            clipId: clip.id,
          });
        }
        if (clip.type === "logo" && media && media.kind !== "image") {
          errors.push({
            code: "wrong-media-kind",
            message: `“${clip.label}” expects an image logo.`,
            clipId: clip.id,
          });
        }
      }
      if (clip.type === "video") {
        if (clip.sourceInMs < 0) {
          errors.push({
            code: "invalid-trim-range",
            message: `“${clip.label}” has a negative source start time.`,
            clipId: clip.id,
          });
        }
        if (clip.sourceOutMs <= clip.sourceInMs) {
          errors.push({
            code: "invalid-trim-range",
            message: `“${clip.label}” out-point must be greater than in-point.`,
            clipId: clip.id,
          });
        }
        if (
          clip.sourceDurationMs !== null &&
          clip.sourceOutMs > clip.sourceDurationMs
        ) {
          errors.push({
            code: "invalid-trim-range",
            message: `“${clip.label}” out-point exceeds the source video duration.`,
            clipId: clip.id,
          });
        }
        if (clip.playbackSpeed <= 0 || clip.playbackSpeed > 4) {
          errors.push({
            code: "invalid-playback-speed",
            message: `“${clip.label}” playback speed must be between 0.25× and 4×.`,
            clipId: clip.id,
          });
        }
        if (clip.volume < 0 || clip.volume > 200) {
          errors.push({
            code: "invalid-volume",
            message: `“${clip.label}” volume must be between 0% and 200%.`,
            clipId: clip.id,
          });
        }
      }
      if (clip.type === "image" || clip.type === "video") {
        if (!transitionTypes.has(clip.transition.type)) {
          errors.push({
            code: "invalid-transition",
            message: `“${clip.label}” has an unsupported transition.`,
            clipId: clip.id,
          });
        } else if (!isInstantTransition(clip.transition.type)) {
          const from = findPreviousVisualClip(visual, clip);
          const check = validateTransitionFor(clip.transition, from, clip);
          if (!from) {
            warnings.push({
              code: "transition-without-neighbour",
              message: `The transition on “${clip.label}” is ignored: no clip ends where it starts.`,
              clipId: clip.id,
            });
          } else if (!check.valid) {
            errors.push({
              code: "transition-too-long",
              message: `The transition on “${clip.label}” is invalid. ${check.message ?? ""}`.trim(),
              clipId: clip.id,
            });
          }
        }
        if (clip.animation.speed <= 0) {
          errors.push({
            code: "invalid-animation-speed",
            message: `“${clip.label}” has an invalid animation speed.`,
            clipId: clip.id,
          });
        }
        for (const keyframe of clip.motion.keyframes) {
          if (
            !Number.isFinite(keyframe.timeMs) ||
            !Number.isFinite(keyframe.value) ||
            keyframe.timeMs < 0
          ) {
            errors.push({
              code: "invalid-keyframe",
              message: `“${clip.label}” has an invalid keyframe.`,
              clipId: clip.id,
            });
            break;
          }
          if (keyframe.timeMs > clip.durationMs) {
            warnings.push({
              code: "keyframe-after-clip",
              message: `“${clip.label}” has a keyframe after the clip end; it has no effect.`,
              clipId: clip.id,
            });
            break;
          }
        }
      }
      if (clip.type === "audio") {
        if (clip.volume < 0 || clip.volume > 200) {
          errors.push({
            code: "invalid-volume",
            message: `“${clip.label}” has an invalid volume.`,
            clipId: clip.id,
          });
        }
        if (clip.fadeInMs + clip.fadeOutMs > clip.durationMs) {
          warnings.push({
            code: "fades-overlap",
            message: `“${clip.label}” has fades longer than the clip; they will be shortened at render time.`,
            clipId: clip.id,
          });
        }
      }
      if (clip.type === "watermark") {
        if (clip.transform.opacity < 0 || clip.transform.opacity > 100) {
          errors.push({
            code: "invalid-opacity",
            message: `Watermark “${clip.label}” opacity must be between 0% and 100%.`,
            clipId: clip.id,
          });
        }
        if (clip.widthPercent <= 0 || clip.heightPercent <= 0 || clip.transform.scale <= 0) {
          errors.push({
            code: "invalid-dimensions",
            message: `Watermark “${clip.label}” has invalid dimensions or scale.`,
            clipId: clip.id,
          });
        }
        if (clip.marginX < 0 || clip.marginX > 45 || clip.marginY < 0 || clip.marginY > 45) {
          errors.push({
            code: "invalid-margin",
            message: `Watermark “${clip.label}” margins must be between 0% and 45%.`,
            clipId: clip.id,
          });
        }
        if (clip.watermarkKind === "text") {
          if (clip.text.trim().length === 0) {
            errors.push({
              code: "empty-watermark-text",
              message: `Text watermark “${clip.label}” cannot be empty.`,
              clipId: clip.id,
            });
          }
          if (!isSupportedWatermarkFont(clip.fontFamily)) {
            warnings.push({
              code: "unsupported-watermark-font",
              message: `Font “${clip.fontFamily}” on “${clip.label}” may fall back to a default system font during export.`,
              clipId: clip.id,
            });
          }
        } else {
          if (!clip.mediaId) {
            errors.push({
              code: "missing-media-reference",
              message: `Watermark “${clip.label}” has no image or logo selected.`,
              clipId: clip.id,
            });
          } else {
            const media = mediaById.get(clip.mediaId);
            if (!media) {
              errors.push({
                code: "missing-media-reference",
                message: `Watermark “${clip.label}” references media that is not in the project.`,
                clipId: clip.id,
              });
            } else if (media.availability === "missing") {
              errors.push({
                code: "missing-media",
                message: `Watermark “${clip.label}” image is missing on disk. Relink it before exporting.`,
                clipId: clip.id,
              });
            } else if (media.kind !== "image") {
              errors.push({
                code: "wrong-media-kind",
                message: `Watermark “${clip.label}” expects an image file.`,
                clipId: clip.id,
              });
            } else if (!isSupportedWatermarkImageExtension(media.extension)) {
              errors.push({
                code: "unsupported-watermark-format",
                message: `Watermark “${clip.label}” uses .${media.extension}, which is unsupported (use PNG, JPG, JPEG, or WebP).`,
                clipId: clip.id,
              });
            }
          }
        }
      }
    });
  }

  const background = composition.background;
  if (background.type === "image" || background.type === "video") {
    if (!background.mediaId) {
      errors.push({
        code: "missing-background-media",
        message: "Choose a background image or video, or switch to a solid color.",
      });
    } else {
      const media = mediaById.get(background.mediaId);
      if (!media) {
        errors.push({
          code: "missing-background-reference",
          message: "The background media reference is missing from the project.",
        });
      } else if (media.availability === "missing") {
        errors.push({
          code: "missing-background-media",
          message: "The background media file is missing. Relink it before exporting.",
        });
      } else if (background.type === "image" && media.kind !== "image") {
        errors.push({
          code: "wrong-background-kind",
          message: "The background image reference is not an image.",
        });
      } else if (background.type === "video" && media.kind !== "video") {
        errors.push({
          code: "wrong-background-kind",
          message: "The background video reference is not a video.",
        });
      }
    }
  }

  const exportSettings = composition.exportSettings;
  if (!EXPORT_FORMATS.has(exportSettings.format)) {
    errors.push({ code: "invalid-format", message: "Unsupported export format." });
  }
  if (!RESOLUTIONS.has(exportSettings.resolution)) {
    errors.push({ code: "invalid-resolution", message: "Unsupported export resolution." });
  }
  if (!FRAME_RATES.has(exportSettings.frameRate)) {
    errors.push({ code: "invalid-frame-rate", message: "Unsupported export frame rate." });
  }
  if (exportSettings.quality === "custom") {
    if (!exportSettings.bitrateKbps || exportSettings.bitrateKbps < 100) {
      errors.push({
        code: "invalid-bitrate",
        message: "Custom quality needs a bitrate of at least 100 kbps.",
      });
    }
  }
  if (exportSettings.aspectRatio !== composition.settings.aspectRatio) {
    warnings.push({
      code: "aspect-mismatch",
      message: "Export aspect ratio differs from the project canvas; the render will be letterboxed.",
    });
  }
  if ((exportSettings.resolution as CompositionResolution) === "4k" && composition.tracks.some((track) => track.clips.length > 50)) {
    warnings.push({
      code: "large-project",
      message: "4K rendering with many clips can be slow on this machine.",
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    durationMs,
  };
}

export function normalizeExportFrameRate(
  frameRate: number,
  composition: ProjectComposition,
): CompositionFrameRate {
  return FRAME_RATES.has(frameRate)
    ? (frameRate as CompositionFrameRate)
    : composition.settings.frameRate;
}
