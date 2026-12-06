import type {
  WatermarkAlignment,
  WatermarkBlendMode,
  WatermarkBox,
  WatermarkKind,
  WatermarkPositionMode,
} from "./watermark";

/**
 * Versioned project composition model.
 *
 * The composition is the single source of truth for both the preview and the
 * export renderer. It contains references to media only — never binary media.
 */

export const COMPOSITION_SCHEMA_VERSION = 2;

/** Maximum number of video or audio tracks a user may add (including the default). */
export const MAX_TRACKS_PER_KIND = 8;

export type CompositionAspectRatio = "16:9" | "9:16" | "1:1" | "4:5" | "4:3";
export type CompositionResolution = "720p" | "1080p" | "1440p" | "4k";
export type CompositionFrameRate = 24 | 25 | 30 | 50 | 60;
export type CompositionFormat = "mp4" | "mov" | "webm";
export type CompositionQuality = "low" | "medium" | "high" | "custom";

export type FitMode = "cover" | "contain" | "blur";
export type TextAlign = "left" | "center" | "right";
export type TextWeight = "300" | "400" | "500" | "600" | "700";

export type EasingId = "linear" | "ease-in" | "ease-out" | "ease-in-out";

export type AnimationPreset =
  | "none"
  | "ken-burns-in"
  | "ken-burns-out"
  | "pan-left"
  | "pan-right"
  | "pan-up"
  | "pan-down"
  | "custom-pan-zoom"
  | "fade-in"
  | "fade-out"
  | "slide-in"
  | "slide-out"
  | "scale-in"
  | "scale-out";

export type TransitionType =
  | "none"
  | "cut"
  | "cross-dissolve"
  | "fade-black"
  | "fade-white"
  | "slide-left"
  | "slide-right"
  | "slide-up"
  | "slide-down"
  | "zoom-in"
  | "zoom-out"
  | "blur"
  | "wipe"
  | "circle-reveal";

/**
 * `left`/`right`/`up`/`down` are the direction a wipe edge travels; `open`/`close`
 * pick whether a circle reveal grows from, or shrinks to, the canvas centre.
 */
export type TransitionDirection = "left" | "right" | "up" | "down" | "open" | "close";

export type EntranceAnimationId =
  | "none"
  | "fade-in"
  | "zoom-in"
  | "zoom-out"
  | "slide-in-left"
  | "slide-in-right"
  | "slide-in-top"
  | "slide-in-bottom"
  | "rotate-in"
  | "bounce-in";

export type ExitAnimationId =
  | "none"
  | "fade-out"
  | "zoom-out"
  | "slide-out-left"
  | "slide-out-right"
  | "slide-out-top"
  | "slide-out-bottom"
  | "rotate-out"
  | "bounce-out";

export type EmphasisAnimationId =
  | "none"
  | "pulse"
  | "shake"
  | "zoom-pulse"
  | "rotate"
  | "floating"
  | "bounce";

export type KeyframeProperty = "x" | "y" | "scaleX" | "scaleY" | "rotation" | "opacity";

export type LogoAlignment =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type ShapeKind =
  | "rectangle"
  | "rounded-rectangle"
  | "circle"
  | "ellipse"
  | "triangle"
  | "diamond"
  | "line"
  | "arrow";
export type BackgroundType = "solid" | "image" | "video";
export type CompositionTrackKind =
  | "video"
  | "image"
  | "audio"
  | "text"
  | "shape"
  | "logo"
  | "watermark";

export interface CompositionSettings {
  width: number;
  height: number;
  frameRate: CompositionFrameRate;
  aspectRatio: CompositionAspectRatio;
}

export interface CompositionTransform {
  /** Horizontal offset as a percentage of the canvas width. */
  x: number;
  /** Vertical offset as a percentage of the canvas height. */
  y: number;
  /** Scale as a percentage; 100 is natural size for the selected fit mode. */
  scale: number;
  /** Rotation in degrees. */
  rotation: number;
  /** Opacity as a percentage. */
  opacity: number;
  flipX: boolean;
  flipY: boolean;
  fit: FitMode;
}

export interface CustomPanZoom {
  startScale: number;
  endScale: number;
  startX: number;
  endX: number;
  startY: number;
  endY: number;
}

export interface AnimationSettings {
  preset: AnimationPreset;
  /** Animation length in milliseconds. Zero means the whole clip. */
  durationMs: number;
  /** Playback speed multiplier for the animation only. */
  speed: number;
  easing: EasingId;
  custom: CustomPanZoom;
}

/**
 * Transition into this clip from the clip that ends where it starts. The
 * outgoing clip holds its last frame while the transition runs, so the timeline
 * length (and audio sync) never changes.
 */
export interface TransitionSettings {
  type: TransitionType;
  durationMs: number;
  direction: TransitionDirection;
  easing: EasingId;
}

/** An entrance or exit animation. Exit `delayMs` ends the animation that long before the clip end. */
export interface TimedAnimation<Id extends string> {
  preset: Id;
  durationMs: number;
  delayMs: number;
  easing: EasingId;
}

/** One loop of an emphasis animation lasts `durationMs`; loops repeat until the clip ends. */
export interface EmphasisAnimation extends TimedAnimation<EmphasisAnimationId> {
  /** Strength as a percentage; 100 is the preset's natural size. */
  intensity: number;
}

/**
 * Offsets applied on top of the clip transform: `x`/`y` are percent of the canvas,
 * `scale` and `opacity` are percentage multipliers (100 = unchanged), `rotation` is degrees.
 */
export interface AnimationValues {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
}

export interface CustomAnimation {
  enabled: boolean;
  durationMs: number;
  delayMs: number;
  easing: EasingId;
  from: AnimationValues;
  to: AnimationValues;
}

/**
 * A keyframe sets `property` to an absolute `value` at `timeMs` after the clip
 * start. `easing` shapes the segment from this keyframe to the next one of the
 * same property. Units: x/y percent of canvas, scaleX/scaleY and opacity
 * percent, rotation degrees.
 */
export interface Keyframe {
  id: string;
  property: KeyframeProperty;
  timeMs: number;
  value: number;
  easing: EasingId;
}

export interface ClipMotion {
  entrance: TimedAnimation<EntranceAnimationId>;
  emphasis: EmphasisAnimation;
  exit: TimedAnimation<ExitAnimationId>;
  custom: CustomAnimation;
  keyframes: Keyframe[];
}

interface BaseClip {
  id: string;
  trackId: string;
  label: string;
  /** Timeline start in milliseconds. */
  startMs: number;
  /** Timeline duration in milliseconds. */
  durationMs: number;
  /** Stacking order inside a track; higher values render above lower values. */
  layerOrder: number;
  locked: boolean;
}

export interface ImageClip extends BaseClip {
  type: "image";
  mediaId: string;
  transform: CompositionTransform;
  /** Camera move (Ken Burns / pan) over the clip. */
  animation: AnimationSettings;
  /** Entrance, emphasis, exit, custom animation and keyframes. */
  motion: ClipMotion;
  transition: TransitionSettings;
}

export interface VideoClip extends BaseClip {
  type: "video";
  mediaId: string;
  /** Source in-point in milliseconds (>= 0). */
  sourceInMs: number;
  /** Source out-point in milliseconds (> sourceInMs). */
  sourceOutMs: number;
  /** Total source video duration in milliseconds; null when unknown. */
  sourceDurationMs: number | null;
  /** Playback speed multiplier (0.25–4). */
  playbackSpeed: number;
  /** Audio volume percentage (0–200). */
  volume: number;
  muted: boolean;
  /** Whether the video's source audio stream is included. */
  audioEnabled: boolean;
  /** True/false if probed; null when browser/adapter cannot inspect audio stream presence. */
  hasAudioStream: boolean | null;
  visible: boolean;
  transform: CompositionTransform;
  animation: AnimationSettings;
  motion: ClipMotion;
  transition: TransitionSettings;
}

export interface AudioClip extends BaseClip {
  type: "audio";
  mediaId: string;
  volume: number;
  fadeInMs: number;
  fadeOutMs: number;
  /** Offset into the source media in milliseconds. */
  trimStartMs: number;
  /** Duration of source media consumed; null means inferred from metadata. */
  sourceDurationMs: number | null;
}

export interface TextClip extends BaseClip {
  type: "text";
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: TextWeight;
  color: string;
  align: TextAlign;
  transform: CompositionTransform;
}

export interface ShapeClip extends BaseClip {
  type: "shape";
  shape: ShapeKind;
  /** Fill colour as `#rrggbb`; `null` means no fill (outline only). */
  fill: string | null;
  stroke: string;
  strokeWidth: number;
  /** Optional label drawn centred inside the shape. Empty = no text. */
  text: string;
  textColor: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: TextWeight;
  transform: CompositionTransform;
}

/**
 * `preset` anchors the logo to `alignment` + `margin`; `custom` places the logo
 * centre at `(50 + transform.x)%`, `(50 + transform.y)%` of the canvas.
 */
export type LogoPositionMode = "preset" | "custom";

export interface LogoClip extends BaseClip {
  type: "logo";
  mediaId: string;
  positionMode: LogoPositionMode;
  alignment: LogoAlignment;
  margin: number;
  transform: CompositionTransform;
  applyToAllScenes: boolean;
  sceneClipIds: string[];
}

export interface WatermarkClip extends BaseClip {
  type: "watermark";
  watermarkKind: WatermarkKind;
  visible: boolean;
  /** Media reference id for image/logo watermarks; null for text watermarks. */
  mediaId: string | null;
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: TextWeight;
  color: string;
  align: TextAlign;
  textBackgroundColor: string | null;
  textBackgroundOpacity: number;
  textOutlineColor: string | null;
  textOutlineWidth: number;
  alignment: WatermarkAlignment;
  positionMode: WatermarkPositionMode;
  marginX: number;
  marginY: number;
  widthPercent: number;
  heightPercent: number;
  preserveAspectRatio: boolean;
  blendMode: WatermarkBlendMode;
  applyToEntireVideo: boolean;
  transform: CompositionTransform;
}

export type CompositionClip =
  | VideoClip
  | ImageClip
  | AudioClip
  | TextClip
  | ShapeClip
  | LogoClip
  | WatermarkClip;

export interface CompositionTrack {
  id: string;
  name: string;
  kind: CompositionTrackKind;
  order: number;
  locked: boolean;
  visible: boolean;
  clips: CompositionClip[];
}

export interface BackgroundSettings {
  type: BackgroundType;
  color: string;
  mediaId: string | null;
  fit: FitMode;
  scale: number;
  x: number;
  y: number;
  opacity: number;
  blur: number;
}

export interface ExportSettings {
  format: CompositionFormat;
  resolution: CompositionResolution;
  aspectRatio: CompositionAspectRatio;
  frameRate: CompositionFrameRate;
  quality: CompositionQuality;
  bitrateKbps: number | null;
}

export interface ProjectComposition {
  schemaVersion: number;
  projectId: string;
  projectName: string;
  settings: CompositionSettings;
  background: BackgroundSettings;
  tracks: CompositionTrack[];
  exportSettings: ExportSettings;
}

export interface CompositionValidationIssue {
  code: string;
  message: string;
  clipId?: string;
}

export interface CompositionValidationResult {
  valid: boolean;
  errors: CompositionValidationIssue[];
  warnings: CompositionValidationIssue[];
  durationMs: number;
}

/** A resolved visual layer produced by the composition evaluator. */
export interface EvaluatedImageLayer {
  clip: ImageClip;
  mediaId: string;
  transform: CompositionTransform;
  fit: FitMode;
  /** Blurred copy is rendered underneath the original image. */
  blurBackground: boolean;
}

export interface EvaluatedVideoLayer {
  clip: VideoClip;
  mediaId: string;
  /** Current timestamp inside the source video in milliseconds. */
  sourceTimeMs: number;
  /** Effective audio gain in 0–1 range (0 when muted or audio disabled). */
  audioGain: number;
  transform: CompositionTransform;
  fit: FitMode;
  blurBackground: boolean;
}

export interface EvaluatedTextLayer {
  clip: TextClip;
  transform: CompositionTransform;
}

export interface EvaluatedShapeLayer {
  clip: ShapeClip;
  transform: CompositionTransform;
}

export interface EvaluatedLogoLayer {
  clip: LogoClip;
  transform: CompositionTransform;
}

export interface EvaluatedWatermarkLayer {
  clip: WatermarkClip;
  transform: CompositionTransform;
  box: WatermarkBox;
}

export interface EvaluatedAudioClip {
  clip: AudioClip;
  /** Effective volume after fades, in the 0–1 range. */
  gain: number;
}

export interface EvaluatedTransition {
  type: TransitionType;
  /** Eased progress, 0 at the start of the transition and 1 at the end. */
  progress: number;
  direction: TransitionDirection;
  fromClip: ImageClip | VideoClip | null;
  fromMediaId: string | null;
  fromTransform: CompositionTransform | null;
}

/**
 * Animated transform of one layer. `x`/`y` are percent of the canvas, `scaleX`/`scaleY`
 * are multipliers (1 = natural size), `rotation` is degrees and `opacity` is 0-1.
 */
export interface LayerState {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  opacity: number;
}

/** Spatial reveal applied to a layer in its own (pre-transform) space. */
export type LayerMask =
  | { kind: "wipe"; direction: "left" | "right" | "up" | "down"; progress: number }
  | { kind: "circle"; direction: "open" | "close"; progress: number };

/** One image or video drawn at the current time, in draw order. */
export interface EvaluatedVisualLayer {
  key: string;
  clip: ImageClip | VideoClip;
  kind: "image" | "video";
  mediaId: string;
  role: "main" | "outgoing";
  /** True while an outgoing clip is frozen on its last frame during a transition. */
  hold: boolean;
  /** Milliseconds since the clip started (clamped to the clip length while held). */
  localTimeMs: number;
  /** Current timestamp inside the source video in milliseconds (video only). */
  sourceTimeMs: number;
  audioGain: number;
  state: LayerState;
  /** Quantised blur level, 0 (sharp) to `BLUR_LEVELS`. */
  blurLevel: number;
  mask: LayerMask | null;
  flipX: boolean;
  flipY: boolean;
  fit: FitMode;
  blurBackground: boolean;
  z: number;
}

/** Solid colour drawn under the transitioning clips (fade to black / white). */
export interface EvaluatedBackdrop {
  color: "black" | "white";
  z: number;
}

export interface EvaluatedFrame {
  timeMs: number;
  durationMs: number;
  background: BackgroundSettings;
  /** Active image and video layers in draw order (bottom first). */
  layers: EvaluatedVisualLayer[];
  backdrops: EvaluatedBackdrop[];
  /** The main video layer, if one is active (read-only convenience view of `layers`). */
  video: EvaluatedVideoLayer | null;
  /** The main image layer, if one is active (read-only convenience view of `layers`). */
  image: EvaluatedImageLayer | null;
  /** The transition currently running into the main image/video layer, if any. */
  transition: EvaluatedTransition | null;
  text: EvaluatedTextLayer[];
  shapes: EvaluatedShapeLayer[];
  logos: EvaluatedLogoLayer[];
  watermarks: EvaluatedWatermarkLayer[];
  audio: EvaluatedAudioClip[];
}
