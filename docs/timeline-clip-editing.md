# Timeline Clip Editing

## Video Track Integration (`src/components/timeline/timeline.tsx`)

- `track-videos` (`Videos`) renders sequential `VideoClip`s with cached JPEG thumbnails (`MediaThumbnail`), clip name, duration badge, selection ring, and left/right trim handles (`Trim start` / `Trim end`).
- **Drag Interactions**:
  - Left handle drag calls `trimVideoStart(..., { anchorEnd: true })`.
  - Right handle drag calls `trimVideoEnd(...)`.
  - Clip body drag reorders clips cleanly on `track-videos` (`reorderClip`).
- **Toolbar Actions**: Split at playhead, Duplicate, Delete (single or multi-select), Timeline Zoom (`50%–400%`), Track Visibility, and Track Lock.
- Locked tracks or locked clips block selection/dragging cleanly.
