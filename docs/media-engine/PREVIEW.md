# Media Preview

Implementation: `src/components/media/media-preview-dialog.tsx`.

## Source

Preview URLs are created by the platform media service from the workspace copy.
The browser reads the file and returns `URL.createObjectURL(file)`.

- Video: `<video controls autoPlay>`.
- Audio: `<audio controls autoPlay>`.
- Image: `<img>` with object-contain sizing.

## Lifecycle

1. Opening the dialog requests a preview URL.
2. The dialog shows a loading state while the file is read.
3. Closing or changing the reference calls `releasePreviewUrl`.
4. A stale async result is released immediately if the dialog closed first.

Only `blob:` URLs are revoked. Empty or missing files show an explicit error, not
a blank player or fabricated poster.

## Limitations

Browser preview support depends on the browser decoder. Metadata or preview gaps
are reported during import. Trimming, compositing and export preview are not
implemented in this phase.

Desktop preview returns `null` because the native backend is absent; the UI does
not claim a working desktop player.
