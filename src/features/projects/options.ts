import type { AspectRatioId, FrameRate, ResolutionId } from "./types";

export interface AspectRatioOption {
  id: AspectRatioId;
  label: string;
  ratio: number;
}

export const ASPECT_RATIO_OPTIONS: readonly AspectRatioOption[] = [
  { id: "16:9", label: "16:9 · Landscape", ratio: 16 / 9 },
  { id: "9:16", label: "9:16 · Portrait", ratio: 9 / 16 },
  { id: "1:1", label: "1:1 · Square", ratio: 1 },
  { id: "4:5", label: "4:5 · Portrait", ratio: 4 / 5 },
  { id: "4:3", label: "4:3 · Classic", ratio: 4 / 3 },
];

export interface ResolutionOption {
  id: ResolutionId;
  label: string;
  /** Short edge in pixels; long edge derives from the aspect ratio. */
  shortEdge: number;
}

export const RESOLUTION_OPTIONS: readonly ResolutionOption[] = [
  { id: "720p", label: "720p · HD", shortEdge: 720 },
  { id: "1080p", label: "1080p · Full HD", shortEdge: 1080 },
  { id: "1440p", label: "1440p · Quad HD", shortEdge: 1440 },
  { id: "4k", label: "4K · Ultra HD", shortEdge: 2160 },
];

export const FRAME_RATE_OPTIONS: readonly FrameRate[] = [24, 25, 30, 50, 60];

export const DEFAULT_PROJECT_DRAFT = {
  name: "",
  aspectRatio: "16:9" as AspectRatioId,
  resolution: "1080p" as ResolutionId,
  fps: 30 as FrameRate,
};
