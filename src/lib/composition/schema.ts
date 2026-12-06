import { createId } from "@/lib/utilities/id";
import {
  COMPOSITION_SCHEMA_VERSION,
  type AnimationSettings,
  type BackgroundSettings,
  type CompositionClip,
  type CompositionFrameRate,
  type CompositionQuality,
  type CompositionTrack,
  type CompositionTrackKind,
  type CompositionTransform,
  type AnimationValues,
  type ClipMotion,
  type EmphasisAnimationId,
  type EntranceAnimationId,
  type ExitAnimationId,
  type ExportSettings,
  type Keyframe,
  type ImageClip,
  type ProjectComposition,
  type ShapeClip,
  type TextClip,
  type TransitionSettings,
  type TransitionType,
  type VideoClip,
  type WatermarkClip,
} from "@/types/composition";

import {
  DEFAULT_ANIMATION,
  DEFAULT_BACKGROUND,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSITION,
  createDefaultComposition,
  createDefaultTracks,
  toAspectRatio,
  toFrameRate,
  toResolution,
} from "./defaults";
import {
  EMPHASIS_ANIMATIONS,
  ENTRANCE_ANIMATIONS,
  EXIT_ANIMATIONS,
  MAX_ANIMATION_MS,
  MAX_KEYFRAMES_PER_PROPERTY,
  createDefaultMotion,
} from "./motion";
import { directionForType, transitionInfo } from "./transitions";
import { ensureDefaultTracks, normalizeComposition, roundMs } from "./timeline";

type UnknownRecord = Record<string, unknown>;

const ENTRANCE_IDS: readonly EntranceAnimationId[] = ["none", ...ENTRANCE_ANIMATIONS.map((item) => item.id)];
const EXIT_IDS: readonly ExitAnimationId[] = ["none", ...EXIT_ANIMATIONS.map((item) => item.id)];
const EMPHASIS_IDS: readonly EmphasisAnimationId[] = ["none", ...EMPHASIS_ANIMATIONS.map((item) => item.id)];

function record(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : {};
}

function number(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function string(value: unknown, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function hexColor(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX_COLOR.test(value) ? value.toLowerCase() : fallback;
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function numericOneOf<T extends number>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "number" && (allowed as readonly number[]).includes(value)
    ? (value as T)
    : fallback;
}

function transform(value: unknown): CompositionTransform {
  const source = record(value);
  return {
    x: number(source.x, DEFAULT_TRANSFORM.x),
    y: number(source.y, DEFAULT_TRANSFORM.y),
    scale: Math.max(1, number(source.scale, DEFAULT_TRANSFORM.scale)),
    rotation: number(source.rotation, DEFAULT_TRANSFORM.rotation),
    opacity: Math.max(0, Math.min(100, number(source.opacity, DEFAULT_TRANSFORM.opacity))),
    flipX: boolean(source.flipX, false),
    flipY: boolean(source.flipY, false),
    fit: oneOf(source.fit, ["cover", "contain", "blur"] as const, DEFAULT_TRANSFORM.fit),
  };
}

function animation(value: unknown): AnimationSettings {
  const source = record(value);
  const custom = record(source.custom);
  return {
    preset: oneOf(
      source.preset,
      [
        "none",
        "ken-burns-in",
        "ken-burns-out",
        "pan-left",
        "pan-right",
        "pan-up",
        "pan-down",
        "custom-pan-zoom",
        "fade-in",
        "fade-out",
        "slide-in",
        "slide-out",
        "scale-in",
        "scale-out",
      ] as const,
      DEFAULT_ANIMATION.preset,
    ),
    durationMs: Math.max(0, number(source.durationMs, DEFAULT_ANIMATION.durationMs)),
    speed: Math.max(0.1, number(source.speed, DEFAULT_ANIMATION.speed)),
    easing: oneOf(
      source.easing,
      ["linear", "ease-in", "ease-out", "ease-in-out"] as const,
      DEFAULT_ANIMATION.easing,
    ),
    custom: {
      startScale: number(custom.startScale, DEFAULT_ANIMATION.custom.startScale),
      endScale: number(custom.endScale, DEFAULT_ANIMATION.custom.endScale),
      startX: number(custom.startX, DEFAULT_ANIMATION.custom.startX),
      endX: number(custom.endX, DEFAULT_ANIMATION.custom.endX),
      startY: number(custom.startY, DEFAULT_ANIMATION.custom.startY),
      endY: number(custom.endY, DEFAULT_ANIMATION.custom.endY),
    },
  };
}

const TRANSITION_TYPES = [
  "none",
  "cut",
  "cross-dissolve",
  "fade-black",
  "fade-white",
  "slide-left",
  "slide-right",
  "slide-up",
  "slide-down",
  "zoom-in",
  "zoom-out",
  "blur",
  "wipe",
  "circle-reveal",
] as const satisfies readonly TransitionType[];

/** Transition ids written by earlier versions, mapped to the closest current type. */
const LEGACY_TRANSITIONS: Record<string, TransitionType> = {
  fade: "cross-dissolve",
  crossfade: "cross-dissolve",
  zoom: "zoom-in",
};

const EASINGS = ["linear", "ease-in", "ease-out", "ease-in-out"] as const;

function transition(value: unknown): TransitionSettings {
  const source = record(value);
  const legacy = typeof source.type === "string" ? LEGACY_TRANSITIONS[source.type] : undefined;
  const type = legacy ?? oneOf(source.type, TRANSITION_TYPES, DEFAULT_TRANSITION.type);
  const info = transitionInfo(type);
  return {
    type,
    durationMs: Math.max(0, Math.round(number(source.durationMs, DEFAULT_TRANSITION.durationMs))),
    direction: directionForType(
      type,
      oneOf(
        source.direction,
        ["left", "right", "up", "down", "open", "close"] as const,
        info.defaultDirection,
      ),
    ),
    easing: oneOf(source.easing, EASINGS, DEFAULT_TRANSITION.easing),
  };
}

function ms(value: unknown, fallback: number, max = MAX_ANIMATION_MS): number {
  return Math.max(0, Math.min(max, Math.round(number(value, fallback))));
}

function animationValues(value: unknown, fallback: AnimationValues): AnimationValues {
  const source = record(value);
  return {
    x: number(source.x, fallback.x),
    y: number(source.y, fallback.y),
    scale: Math.max(1, number(source.scale, fallback.scale)),
    rotation: number(source.rotation, fallback.rotation),
    opacity: Math.max(0, Math.min(100, number(source.opacity, fallback.opacity))),
  };
}

const KEYFRAME_IDS = ["x", "y", "scaleX", "scaleY", "rotation", "opacity"] as const;

function parseMotion(value: unknown, clipDurationMs: number): ClipMotion {
  const source = record(value);
  const defaults = createDefaultMotion();
  const entrance = record(source.entrance);
  const emphasis = record(source.emphasis);
  const exit = record(source.exit);
  const custom = record(source.custom);

  const keyframes: Keyframe[] = [];
  const perProperty = new Map<string, number>();
  const seen = new Set<string>();
  if (Array.isArray(source.keyframes)) {
    for (const entry of source.keyframes) {
      const item = record(entry);
      const property = oneOf(item.property, KEYFRAME_IDS, "x");
      if (typeof item.property !== "string" || !(KEYFRAME_IDS as readonly string[]).includes(item.property)) {
        continue;
      }
      if (typeof item.value !== "number" || !Number.isFinite(item.value)) continue;
      const count = perProperty.get(property) ?? 0;
      if (count >= MAX_KEYFRAMES_PER_PROPERTY) continue;
      perProperty.set(property, count + 1);
      let id = string(item.id, createId("kf"));
      if (seen.has(id)) id = createId("kf");
      seen.add(id);
      keyframes.push({
        id,
        property,
        timeMs: Math.max(0, Math.min(clipDurationMs, Math.round(number(item.timeMs, 0)))),
        value: item.value,
        easing: oneOf(item.easing, EASINGS, "ease-in-out"),
      });
    }
  }

  return {
    entrance: {
      preset: oneOf(entrance.preset, ENTRANCE_IDS, "none"),
      durationMs: ms(entrance.durationMs, defaults.entrance.durationMs),
      delayMs: ms(entrance.delayMs, 0),
      easing: oneOf(entrance.easing, EASINGS, defaults.entrance.easing),
    },
    emphasis: {
      preset: oneOf(emphasis.preset, EMPHASIS_IDS, "none"),
      durationMs: Math.max(100, ms(emphasis.durationMs, defaults.emphasis.durationMs)),
      delayMs: ms(emphasis.delayMs, 0),
      easing: oneOf(emphasis.easing, EASINGS, defaults.emphasis.easing),
      intensity: Math.max(0, Math.min(300, number(emphasis.intensity, 100))),
    },
    exit: {
      preset: oneOf(exit.preset, EXIT_IDS, "none"),
      durationMs: ms(exit.durationMs, defaults.exit.durationMs),
      delayMs: ms(exit.delayMs, 0),
      easing: oneOf(exit.easing, EASINGS, defaults.exit.easing),
    },
    custom: {
      enabled: boolean(custom.enabled, false),
      durationMs: ms(custom.durationMs, defaults.custom.durationMs),
      delayMs: ms(custom.delayMs, 0),
      easing: oneOf(custom.easing, EASINGS, defaults.custom.easing),
      from: animationValues(custom.from, defaults.custom.from),
      to: animationValues(custom.to, defaults.custom.to),
    },
    keyframes,
  };
}

function baseClip(value: UnknownRecord, trackId: string, index: number) {
  return {
    id: string(value.id, createId("clip")),
    trackId,
    label: string(value.label, `Clip ${index + 1}`),
    startMs: roundMs(number(value.startMs, 0)),
    durationMs: Math.max(1, roundMs(number(value.durationMs, 4_000))),
    layerOrder: number(value.layerOrder, index + 1),
    locked: boolean(value.locked, false),
  };
}

function parseClip(
  value: unknown,
  trackId: string,
  kind: CompositionTrackKind,
  index: number,
): CompositionClip | null {
  const source = record(value);
  const type = string(source.type, kind);
  const base = baseClip(source, trackId, index);
  switch (type) {
    case "video": {
      const sourceInMs = Math.max(0, roundMs(number(source.sourceInMs, 0)));
      const sourceDurationMs =
        typeof source.sourceDurationMs === "number" && Number.isFinite(source.sourceDurationMs)
          ? Math.max(1, roundMs(source.sourceDurationMs))
          : null;
      const rawOut = roundMs(
        number(source.sourceOutMs, sourceDurationMs ?? sourceInMs + base.durationMs),
      );
      const sourceOutMs = Math.max(
        sourceInMs + 250,
        sourceDurationMs !== null ? Math.min(rawOut, sourceDurationMs) : rawOut,
      );
      const playbackSpeed = Math.max(0.25, Math.min(4, number(source.playbackSpeed, 1)));
      return {
        ...base,
        type: "video",
        mediaId: string(source.mediaId, ""),
        sourceInMs,
        sourceOutMs,
        sourceDurationMs,
        durationMs: Math.max(250, Math.round((sourceOutMs - sourceInMs) / playbackSpeed)),
        playbackSpeed,
        volume: Math.max(0, Math.min(200, number(source.volume, 100))),
        muted: boolean(source.muted, false),
        audioEnabled: boolean(source.audioEnabled, true),
        hasAudioStream: typeof source.hasAudioStream === "boolean" ? source.hasAudioStream : null,
        visible: boolean(source.visible, true),
        transform: transform(source.transform),
        animation: animation(source.animation),
        motion: parseMotion(source.motion, Math.max(250, Math.round((sourceOutMs - sourceInMs) / playbackSpeed))),
        transition: transition(source.transition),
      } satisfies VideoClip;
    }
    case "image":
      return {
        ...base,
        type: "image",
        mediaId: string(source.mediaId, ""),
        transform: transform(source.transform),
        animation: animation(source.animation),
        motion: parseMotion(source.motion, base.durationMs),
        transition: transition(source.transition),
      } satisfies ImageClip;
    case "audio":
      return {
        ...base,
        type: "audio",
        mediaId: string(source.mediaId, ""),
        volume: Math.max(0, Math.min(200, number(source.volume, 100))),
        fadeInMs: Math.max(0, number(source.fadeInMs, 0)),
        fadeOutMs: Math.max(0, number(source.fadeOutMs, 0)),
        trimStartMs: Math.max(0, number(source.trimStartMs, 0)),
        sourceDurationMs:
          typeof source.sourceDurationMs === "number"
            ? Math.max(0, source.sourceDurationMs)
            : null,
      };
    case "text":
      return {
        ...base,
        type: "text",
        text: string(source.text, string(source.label, "Your title")),
        fontFamily: string(source.fontFamily, "Inter"),
        fontSize: Math.max(8, number(source.fontSize, 64)),
        fontWeight: oneOf(source.fontWeight, ["300", "400", "500", "600", "700"] as const, "600"),
        color: string(source.color, "#ffffff"),
        align: oneOf(source.align, ["left", "center", "right"] as const, "center"),
        transform: transform(source.transform),
      } satisfies TextClip;
    case "shape":
      return {
        ...base,
        type: "shape",
        shape: oneOf(
          source.shape,
          [
            "rectangle",
            "rounded-rectangle",
            "circle",
            "ellipse",
            "triangle",
            "diamond",
            "line",
            "arrow",
          ] as const,
          "rectangle",
        ),
        fill: source.fill === null ? null : hexColor(source.fill, "#ffffff"),
        stroke: hexColor(source.stroke, "#ffffff"),
        strokeWidth: Math.max(0, number(source.strokeWidth, 0)),
        text: string(source.text, ""),
        textColor: hexColor(source.textColor, "#111827"),
        fontFamily: string(source.fontFamily, "Inter"),
        fontSize: Math.max(8, number(source.fontSize, 36)),
        fontWeight: oneOf(source.fontWeight, ["300", "400", "500", "600", "700"] as const, "600"),
        transform: transform(source.transform),
      } satisfies ShapeClip;
    case "logo":
      return {
        ...base,
        type: "logo",
        mediaId: string(source.mediaId, ""),
        positionMode: oneOf(source.positionMode, ["preset", "custom"] as const, "preset"),
        alignment: oneOf(
          source.alignment,
          [
            "top-left",
            "top-center",
            "top-right",
            "center",
            "bottom-left",
            "bottom-center",
            "bottom-right",
          ] as const,
          "top-left",
        ),
        margin: Math.max(0, number(source.margin, 4)),
        transform: transform(source.transform),
        applyToAllScenes: boolean(source.applyToAllScenes, true),
        sceneClipIds: Array.isArray(source.sceneClipIds)
          ? source.sceneClipIds.filter((id): id is string => typeof id === "string")
          : [],
      };
    case "watermark":
      return {
        ...base,
        type: "watermark",
        watermarkKind: oneOf(source.watermarkKind, ["image", "logo", "text"] as const, "text"),
        visible: boolean(source.visible, true),
        mediaId: typeof source.mediaId === "string" && source.mediaId.length > 0 ? source.mediaId : null,
        text: typeof source.text === "string" ? source.text : "© Easy Editing",
        fontFamily: string(source.fontFamily, "Inter"),
        fontSize: Math.max(8, Math.min(240, number(source.fontSize, 36))),
        fontWeight: oneOf(source.fontWeight, ["300", "400", "500", "600", "700"] as const, "600"),
        color: string(source.color, "#ffffff"),
        align: oneOf(source.align, ["left", "center", "right"] as const, "center"),
        textBackgroundColor:
          typeof source.textBackgroundColor === "string" && source.textBackgroundColor.length > 0
            ? source.textBackgroundColor
            : null,
        textBackgroundOpacity: Math.max(0, Math.min(100, number(source.textBackgroundOpacity, 60))),
        textOutlineColor:
          typeof source.textOutlineColor === "string" && source.textOutlineColor.length > 0
            ? source.textOutlineColor
            : null,
        textOutlineWidth: Math.max(0, Math.min(16, number(source.textOutlineWidth, 0))),
        alignment: oneOf(
          source.alignment,
          [
            "top-left",
            "top-center",
            "top-right",
            "center",
            "bottom-left",
            "bottom-center",
            "bottom-right",
          ] as const,
          "bottom-right",
        ),
        positionMode: oneOf(source.positionMode, ["preset", "custom"] as const, "preset"),
        marginX: Math.max(0, Math.min(45, number(source.marginX, 4))),
        marginY: Math.max(0, Math.min(45, number(source.marginY, 4))),
        widthPercent: Math.max(1, Math.min(100, number(source.widthPercent, 18))),
        heightPercent: Math.max(1, Math.min(100, number(source.heightPercent, 10))),
        preserveAspectRatio: boolean(source.preserveAspectRatio, true),
        blendMode: oneOf(
          source.blendMode,
          ["normal", "multiply", "screen", "overlay"] as const,
          "normal",
        ),
        applyToEntireVideo: boolean(source.applyToEntireVideo, true),
        transform: transform(source.transform),
      } satisfies WatermarkClip;
    default:
      return null;
  }
}

function parseBackground(value: unknown): BackgroundSettings {
  const source = record(value);
  return {
    type: oneOf(source.type, ["solid", "image", "video"] as const, DEFAULT_BACKGROUND.type),
    color: string(source.color, DEFAULT_BACKGROUND.color),
    mediaId: typeof source.mediaId === "string" ? source.mediaId : null,
    fit: oneOf(source.fit, ["cover", "contain", "blur"] as const, DEFAULT_BACKGROUND.fit),
    scale: Math.max(1, number(source.scale, DEFAULT_BACKGROUND.scale)),
    x: number(source.x, DEFAULT_BACKGROUND.x),
    y: number(source.y, DEFAULT_BACKGROUND.y),
    opacity: Math.max(0, Math.min(100, number(source.opacity, DEFAULT_BACKGROUND.opacity))),
    blur: Math.max(0, number(source.blur, DEFAULT_BACKGROUND.blur)),
  };
}

function parseExportSettings(
  value: unknown,
  fallback: ProjectComposition["settings"],
): ExportSettings {
  const source = record(value);
  const aspectRatio = toAspectRatio(string(source.aspectRatio, fallback.aspectRatio));
  return {
    format: oneOf(source.format, ["mp4", "mov", "webm"] as const, "mp4"),
    resolution: oneOf(
      source.resolution,
      ["720p", "1080p", "1440p", "4k"] as const,
      toResolution(Math.min(fallback.width, fallback.height)),
    ),
    aspectRatio,
    frameRate: numericOneOf(
      source.frameRate,
      [24, 25, 30, 50, 60] as const,
      fallback.frameRate,
    ),
    quality: oneOf(source.quality, ["low", "medium", "high", "custom"] as const, "high" as CompositionQuality),
    bitrateKbps:
      typeof source.bitrateKbps === "number" && Number.isFinite(source.bitrateKbps)
        ? Math.max(100, Math.round(source.bitrateKbps))
        : null,
  };
}

function parseTracks(value: unknown): CompositionTrack[] {
  if (!Array.isArray(value) || value.length === 0) {
    return createDefaultTracks();
  }
  const kinds: CompositionTrackKind[] = [
    "video",
    "image",
    "audio",
    "text",
    "shape",
    "logo",
    "watermark",
  ];
  return value.map((entry, index) => {
    const source = record(entry);
    const kind = oneOf(source.kind, kinds, "image");
    const id = string(source.id, `track-${kind}-${index}`);
    const clips = Array.isArray(source.clips)
      ? source.clips
          .map((clip, clipIndex) => parseClip(clip, id, kind, clipIndex))
          .filter((clip): clip is CompositionClip => Boolean(clip))
      : [];
    return {
      id,
      name: string(source.name, kind.charAt(0).toUpperCase() + kind.slice(1)),
      kind,
      order: number(source.order, index),
      locked: boolean(source.locked, false),
      visible: boolean(source.visible, true),
      clips,
    };
  });
}

/**
 * Migrate legacy or pre-versioned composition payloads to the current schema
 * version before normalization.
 */
export function migrateCompositionPayload(value: unknown): {
  data: UnknownRecord;
  migratedFrom: number | null;
  warning: string | null;
} {
  const source = record(value);
  const rawVersion = typeof source.schemaVersion === "number" ? source.schemaVersion : null;

  if (rawVersion !== null && rawVersion > COMPOSITION_SCHEMA_VERSION) {
    return {
      data: source,
      migratedFrom: rawVersion,
      warning: `Composition schema v${rawVersion} is newer than supported v${COMPOSITION_SCHEMA_VERSION}; unknown fields were ignored.`,
    };
  }

  // Legacy v0 / Phase 01 shape stored tracks under `timeline.tracks`.
  if (!Array.isArray(source.tracks) && source.timeline && typeof source.timeline === "object") {
    const legacyTimeline = record(source.timeline);
    if (Array.isArray(legacyTimeline.tracks)) {
      return {
        data: { ...source, schemaVersion: COMPOSITION_SCHEMA_VERSION, tracks: legacyTimeline.tracks },
        migratedFrom: rawVersion ?? 0,
        warning: null,
      };
    }
  }

  // v1 → v2: multi-track-ready schema (normalized orders applied in ensureDefaultTracks).
  if (rawVersion === null || rawVersion < COMPOSITION_SCHEMA_VERSION) {
    return {
      data: { ...source, schemaVersion: COMPOSITION_SCHEMA_VERSION },
      migratedFrom: rawVersion ?? 0,
      warning: null,
    };
  }

  return { data: source, migratedFrom: null, warning: null };
}

/**
 * Parse, migrate and normalize a persisted composition. Unknown fields are
 * ignored; malformed clips are dropped instead of corrupting the editor.
 */
export function normalizeCompositionInput(
  value: unknown,
  fallback: {
    projectId: string;
    projectName: string;
    width: number;
    height: number;
    frameRate: number;
    aspectRatio: string;
  },
): ProjectComposition {
  const { data: source } = migrateCompositionPayload(value);
  const base = createDefaultComposition(fallback);
  const settingsSource = record(source.settings);
  const width = Math.max(16, Math.round(number(settingsSource.width, base.settings.width)));
  const height = Math.max(16, Math.round(number(settingsSource.height, base.settings.height)));
  const frameRate = numericOneOf(
    settingsSource.frameRate,
    [24, 25, 30, 50, 60] as const,
    toFrameRate(fallback.frameRate) as CompositionFrameRate,
  );
  const settings = {
    width,
    height,
    frameRate,
    aspectRatio: toAspectRatio(string(settingsSource.aspectRatio, fallback.aspectRatio)),
  };
  const composition: ProjectComposition = {
    schemaVersion: COMPOSITION_SCHEMA_VERSION,
    projectId: string(source.projectId, fallback.projectId),
    projectName: string(source.projectName, fallback.projectName),
    settings,
    background: parseBackground(source.background),
    tracks: parseTracks(source.tracks),
    exportSettings: parseExportSettings(source.exportSettings, settings),
  };
  return normalizeComposition(ensureDefaultTracks(composition));
}

export function serializeComposition(composition: ProjectComposition): string {
  return JSON.stringify(composition);
}

export function parseCompositionJson(
  json: string,
  fallback: Parameters<typeof normalizeCompositionInput>[1],
): ProjectComposition {
  try {
    return normalizeCompositionInput(JSON.parse(json), fallback);
  } catch {
    return createDefaultComposition(fallback);
  }
}
