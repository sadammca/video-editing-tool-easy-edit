# Watermark Timeline Integration

## Implementation Notes

- **Track**: `track-watermarks` (`kind: "watermark"`) is included in `DEFAULT_TRACKS` (`src/lib/composition/defaults.ts`) and added automatically to older v1 projects via `ensureDefaultTracks`.
- **Simultaneous Layers**: Unlike sequential image clips, `normalizeTrack` and `validateComposition` allow watermark clips on `track-watermarks` to overlap in time so multiple watermarks can render concurrently across layers (`layerOrder`).
- **Operations**: Add, select, move (`moveClip`), resize (`resizeClip`), duplicate (`duplicateClip`), split (`splitClip`), remove (`removeClip` / `removeClips`), track visibility/lock, and per-clip visibility/lock.
- **Timing**: Clips with `applyToEntireVideo: true` stay active across `[0, timelineDurationMs)`; interval watermarks render during `[startMs, startMs + durationMs)`.
