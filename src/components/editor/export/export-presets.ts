import type {
  CompositionAspectRatio,
  CompositionFrameRate,
  CompositionQuality,
  CompositionResolution,
  ExportSettings,
} from "@/types/composition";

export type ExportPresetId =
  | "youtube"
  | "instagram-reels"
  | "instagram-post"
  | "tiktok"
  | "high-quality";

export interface ExportPreset {
  id: ExportPresetId;
  label: string;
  description: string;
  settings: Pick<
    ExportSettings,
    "format" | "resolution" | "aspectRatio" | "frameRate" | "quality"
  > & { bitrateKbps?: number | null };
}

export const EXPORT_PRESETS: readonly ExportPreset[] = [
  {
    id: "youtube",
    label: "YouTube",
    description: "16:9 · 1080p · 30 FPS",
    settings: {
      format: "mp4",
      resolution: "1080p",
      aspectRatio: "16:9",
      frameRate: 30,
      quality: "high",
      bitrateKbps: null,
    },
  },
  {
    id: "instagram-reels",
    label: "Instagram Reels",
    description: "9:16 · 1080p · 30 FPS",
    settings: {
      format: "mp4",
      resolution: "1080p",
      aspectRatio: "9:16",
      frameRate: 30,
      quality: "high",
      bitrateKbps: null,
    },
  },
  {
    id: "instagram-post",
    label: "Instagram Post",
    description: "1:1 · 1080p · 30 FPS",
    settings: {
      format: "mp4",
      resolution: "1080p",
      aspectRatio: "1:1",
      frameRate: 30,
      quality: "high",
      bitrateKbps: null,
    },
  },
  {
    id: "tiktok",
    label: "TikTok",
    description: "9:16 · 1080p · 30 FPS",
    settings: {
      format: "mp4",
      resolution: "1080p",
      aspectRatio: "9:16",
      frameRate: 30,
      quality: "high",
      bitrateKbps: null,
    },
  },
  {
    id: "high-quality",
    label: "High Quality",
    description: "16:9 · 1440p · 60 FPS",
    settings: {
      format: "mp4",
      resolution: "1440p",
      aspectRatio: "16:9",
      frameRate: 60,
      quality: "high",
      bitrateKbps: null,
    },
  },
] as const;

export function matchExportPreset(settings: ExportSettings): ExportPresetId | null {
  for (const preset of EXPORT_PRESETS) {
    const s = preset.settings;
    if (
      settings.format === s.format &&
      settings.resolution === s.resolution &&
      settings.aspectRatio === s.aspectRatio &&
      settings.frameRate === s.frameRate &&
      settings.quality === s.quality
    ) {
      return preset.id;
    }
  }
  return null;
}

export const ASPECT_RATIO_OPTIONS: readonly {
  value: CompositionAspectRatio;
  label: string;
}[] = [
  { value: "16:9", label: "16:9 Landscape" },
  { value: "9:16", label: "9:16 Portrait" },
  { value: "1:1", label: "1:1 Square" },
  { value: "4:5", label: "4:5 Social Media" },
  { value: "4:3", label: "4:3 Classic" },
];

export const RESOLUTION_OPTIONS: readonly {
  value: CompositionResolution;
  label: string;
}[] = [
  { value: "720p", label: "720p" },
  { value: "1080p", label: "1080p" },
  { value: "1440p", label: "1440p" },
  { value: "4k", label: "4K" },
];

export const FRAME_RATE_OPTIONS: readonly {
  value: CompositionFrameRate;
  label: string;
}[] = [
  { value: 24, label: "24 FPS" },
  { value: 25, label: "25 FPS" },
  { value: 30, label: "30 FPS" },
  { value: 50, label: "50 FPS" },
  { value: 60, label: "60 FPS" },
];

/** Primary quality tiers shown in the main settings grid. */
export const QUALITY_OPTIONS: readonly {
  value: CompositionQuality;
  label: string;
}[] = [
  { value: "low", label: "Standard" },
  { value: "medium", label: "High" },
  { value: "high", label: "Best" },
];
