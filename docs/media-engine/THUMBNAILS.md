# Thumbnails

Implementation: `src/lib/platform/browser/browser-thumbnail.ts`.

## Behavior

- Images: decoded with an `Image` element, drawn to a canvas, encoded as JPEG.
- Video: first decoded frame is drawn to a canvas and encoded as JPEG.
- Audio: `null`; the library shows a music icon instead of fake artwork.
- Negative/zero dimensions return `null` rather than an error thumbnail.

Default maximum output is 320×320 with aspect ratio preserved; very small media is
not upscaled. Default JPEG quality is 0.82.

## Cache key

```
Workspace-Settings/Thumbnails/<mediaId>-<lastModifiedMs>-<sizeBytes>.jpg
```

The key changes when the source identity changes. Thumbnail writes are best-effort:
a valid import still succeeds with `thumbnailPath: null` and a warning.

## Display

`src/components/media/media-thumbnail.tsx` reads the thumbnail bytes through the
platform file service, creates a temporary object URL and revokes it on unmount or
path change. Images use `loading="lazy"`. Workspace blob URLs bypass the Next image
optimizer via an explicit lint exception.

## Cleanup

Thumbnails are cache files inside the workspace. Temporary cleanup only removes
files listed in the temporary manifest; it does not delete thumbnails or imports.
A future workspace maintenance action may prune unreferenced thumbnails separately.
