# Performance Optimization

## Implementation Notes

- **Windowed Preview URLs**: `useMediaPreviewUrls(items, neededIds)` (`src/hooks/use-media-preview-urls.ts`) accepts `neededIds` computed by `collectNeededMediaIds` (`src/components/editor/preview-stage.tsx`). Only the active image scene, previous/next adjacent scenes, background media, visible logos, and audio clips have active Object URLs; inactive scenes in large projects are not kept decoded simultaneously.
- **URL Cache & Revocation**: Object URLs are cached by media signature across playhead ticks and revoked on replacement, removal, or unmount.
- **UI Responsiveness**:
  - Slider edits coalesce undo history (`COALESCE_WINDOW_MS = 600`) to avoid copying history arrays 60 times per second.
  - Native FFmpeg rendering executes in a dedicated Rust background thread (`std::thread::spawn` in `src-tauri/src/commands/export.rs`), keeping the WebView UI responsive.

## Error Handling

- Failed object URL resolution records per-media errors without crashing sibling media items.
- Cancellation immediately kills the spawned FFmpeg process and cleans up its temporary file.

## Testing Guidance

- Verified with multi-image E2E timelines and `tests/unit/editor-store.test.tsx`.
