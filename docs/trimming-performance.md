# Trimming Performance

## Optimizations

- **Non-Destructive Metadata**: Trimming, splitting, duplicating, and section editing modify lightweight `VideoClip` JSON metadata only—never copying or rewriting multi-gigabyte source videos.
- **Windowed Media Loading**: `collectNeededMediaIds` (`src/components/editor/preview-stage.tsx`) loads Object URLs only for active and adjacent video clips rather than holding every project video in memory.
- **Cached Thumbnails**: `Timeline` displays pre-generated JPEG thumbnails (`thumbnailPath`) generated once on import (`browser-thumbnail.ts`).
- **Coalesced History**: Dragging trim sliders uses `coalesceKey` (`trim-in-<id>`, `trim-out-<id>`) so smooth drags create one undoable step.
