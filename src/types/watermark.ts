import type {
  CompositionTransform,
  LogoAlignment,
  TextAlign,
  TextWeight,
} from "./composition";

export type WatermarkKind = "image" | "logo" | "text";
export type WatermarkBlendMode = "normal" | "multiply" | "screen" | "overlay";
export type WatermarkPositionMode = "preset" | "custom";
export type WatermarkAlignment = LogoAlignment;

export interface WatermarkBox {
  /** Left edge in output composition pixels. */
  xPx: number;
  /** Top edge in output composition pixels. */
  yPx: number;
  /** Width in output composition pixels. */
  widthPx: number;
  /** Height in output composition pixels. */
  heightPx: number;
  /** Left edge as percentage (0–100) of output composition width. */
  xPercent: number;
  /** Top edge as percentage (0–100) of output composition height. */
  yPercent: number;
  /** Width as percentage of output composition width. */
  widthPercent: number;
  /** Height as percentage of output composition height. */
  heightPercent: number;
}

export interface WatermarkPreset {
  id: string;
  name: string;
  watermarkKind: WatermarkKind;
  /** Referenced media id (metadata/reference only, never binary data). */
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
  defaultDurationMs: number;
  transform: CompositionTransform;
  createdAt: string;
  updatedAt: string;
}

export type BatchWatermarkItemStatus =
  | "queued"
  | "validating"
  | "rendering"
  | "completed"
  | "failed"
  | "cancelled";

export interface BatchWatermarkFileItem {
  id: string;
  name: string;
  sourcePath: string;
  sizeBytes: number;
  status: BatchWatermarkItemStatus;
  percent: number | null;
  outputPath: string | null;
  error: string | null;
}

export interface BatchWatermarkJobConfig {
  preset: WatermarkPreset;
  outputDirectory: string;
  format: "mp4" | "mov" | "webm";
}

export interface BatchWatermarkSummary {
  total: number;
  completed: number;
  failed: number;
  cancelled: number;
}
