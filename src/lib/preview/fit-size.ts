/**
 * Largest width/height that fits inside a container while keeping `aspectRatio`
 * (width / height). Returns zeros when the container has no usable space.
 */
export function fitSizeInContainer(
  containerWidth: number,
  containerHeight: number,
  aspectRatio: number,
): { width: number; height: number } {
  const width = Math.max(0, containerWidth);
  const height = Math.max(0, containerHeight);
  const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 16 / 9;

  if (width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }

  const heightFromWidth = width / ratio;
  if (heightFromWidth <= height) {
    return { width, height: heightFromWidth };
  }

  return { width: height * ratio, height };
}

/** Pixel size of the preview canvas at a given zoom percentage (100 = fit). */
export function zoomedPreviewSize(
  fit: { width: number; height: number },
  zoomPercent: number,
): { width: number; height: number } {
  const zoom = Math.max(50, Math.min(150, zoomPercent)) / 100;
  return {
    width: fit.width * zoom,
    height: fit.height * zoom,
  };
}
