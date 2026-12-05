import type { WatermarkClip } from "@/types/composition";
import type { WatermarkBox } from "@/types/watermark";

export const SUPPORTED_WATERMARK_IMAGE_EXTENSIONS = [
  "png",
  "jpg",
  "jpeg",
  "webp",
] as const;

export const SAFE_WATERMARK_FONTS = [
  "Inter",
  "Georgia",
  "Arial",
  "Courier New",
  "Times New Roman",
] as const;

export const DEFAULT_WATERMARK_FONT = "Inter";

export function isSupportedWatermarkImageExtension(extension: string): boolean {
  return (SUPPORTED_WATERMARK_IMAGE_EXTENSIONS as readonly string[]).includes(
    extension.toLowerCase(),
  );
}

export function isSupportedWatermarkFont(fontFamily: string): boolean {
  return (SAFE_WATERMARK_FONTS as readonly string[]).includes(fontFamily);
}

/**
 * Compute deterministic watermark pixel coordinates and percentages against the
 * actual output composition dimensions (`canvasWidth` × `canvasHeight`).
 *
 * Both PreviewStage and FFmpeg export consume this exact function so preview
 * placement matches final rendered pixels.
 */
export function computeWatermarkBox(
  watermark: Pick<
    WatermarkClip,
    | "watermarkKind"
    | "alignment"
    | "positionMode"
    | "marginX"
    | "marginY"
    | "widthPercent"
    | "heightPercent"
    | "preserveAspectRatio"
    | "transform"
    | "fontSize"
    | "text"
  >,
  canvasWidth: number,
  canvasHeight: number,
  mediaAspectRatio: number | null = null,
): WatermarkBox {
  const safeW = Math.max(16, canvasWidth);
  const safeH = Math.max(16, canvasHeight);
  const scaleFactor = Math.max(0.01, watermark.transform.scale / 100);

  let widthPx = safeW * (Math.max(1, watermark.widthPercent) / 100) * scaleFactor;
  let heightPx = safeH * (Math.max(1, watermark.heightPercent) / 100) * scaleFactor;

  if (watermark.preserveAspectRatio) {
    if (watermark.watermarkKind === "text") {
      // Scale text bounding box cleanly around font size when aspect ratio is locked.
      const lines = Math.max(1, watermark.text.split("\n").length);
      const scaledFont = Math.max(8, (watermark.fontSize * safeH) / 1080) * scaleFactor;
      heightPx = Math.max(scaledFont * 1.3 * lines, heightPx);
    } else if (mediaAspectRatio && Number.isFinite(mediaAspectRatio) && mediaAspectRatio > 0) {
      heightPx = widthPx / mediaAspectRatio;
    } else {
      // Default square/landscape box when natural aspect ratio is unknown.
      heightPx = widthPx * (watermark.heightPercent / Math.max(1, watermark.widthPercent));
    }
  }

  widthPx = Math.max(4, Math.min(safeW * 4, widthPx));
  heightPx = Math.max(4, Math.min(safeH * 4, heightPx));

  let xPx = 0;
  let yPx = 0;

  if (watermark.positionMode === "custom") {
    const centerX = safeW * (0.5 + watermark.transform.x / 100);
    const centerY = safeH * (0.5 + watermark.transform.y / 100);
    xPx = centerX - widthPx / 2;
    yPx = centerY - heightPx / 2;
  } else {
    const mx = safeW * (Math.max(0, Math.min(45, watermark.marginX)) / 100);
    const my = safeH * (Math.max(0, Math.min(45, watermark.marginY)) / 100);
    const offsetX = safeW * (watermark.transform.x / 100);
    const offsetY = safeH * (watermark.transform.y / 100);

    switch (watermark.alignment) {
      case "top-left":
        xPx = mx + offsetX;
        yPx = my + offsetY;
        break;
      case "top-center":
        xPx = (safeW - widthPx) / 2 + offsetX;
        yPx = my + offsetY;
        break;
      case "top-right":
        xPx = safeW - widthPx - mx + offsetX;
        yPx = my + offsetY;
        break;
      case "center":
        xPx = (safeW - widthPx) / 2 + offsetX;
        yPx = (safeH - heightPx) / 2 + offsetY;
        break;
      case "bottom-left":
        xPx = mx + offsetX;
        yPx = safeH - heightPx - my + offsetY;
        break;
      case "bottom-center":
        xPx = (safeW - widthPx) / 2 + offsetX;
        yPx = safeH - heightPx - my + offsetY;
        break;
      case "bottom-right":
        xPx = safeW - widthPx - mx + offsetX;
        yPx = safeH - heightPx - my + offsetY;
        break;
    }
  }

  return {
    xPx: Math.round(xPx),
    yPx: Math.round(yPx),
    widthPx: Math.round(widthPx),
    heightPx: Math.round(heightPx),
    xPercent: (xPx / safeW) * 100,
    yPercent: (yPx / safeH) * 100,
    widthPercent: (widthPx / safeW) * 100,
    heightPercent: (heightPx / safeH) * 100,
  };
}
