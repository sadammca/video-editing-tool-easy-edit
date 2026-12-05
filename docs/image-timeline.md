# Image Timeline

## Implementation Notes

- **Core Module**: `src/lib/composition/timeline.ts` and `src/components/timeline/timeline.tsx`.
- **Clip Model**: `ImageClip` stores `id`, `trackId`, `mediaId`, `startMs`, `durationMs`, `layerOrder`, `transform`, `animation`, and `transition`.
- **Operations**:
  - `addImageClip`, `removeClip`, `removeClips` (bulk delete)
  - `moveClip`, `resizeClip` (ripple on image track, non-ripple optional on overlay/audio tracks)
  - `reorderClip`, `nudgeClipOrder` (image track packs contiguously from `0ms`)
  - `duplicateClip`, `splitClip`
- **Multi-select & Zoom**: `Shift`/`Cmd`/`Ctrl`+click toggles additive selection (`selectedClipIds` in `EditorState`); timeline zoom clamps between `0.5x` and `4x`.

## Error Handling

- `boundedDuration` clamps clip durations to `[250ms, 600000ms]`, preventing negative or zero durations.
- `normalizeTrack` resolves overlapping clips deterministically and `validateTransitionDuration` clamps transitions that exceed adjacent clip lengths.
- Locked tracks block pointer dragging and clip edits.

## Testing Guidance

- `tests/unit/composition.test.ts`: tests add, resize (including negative duration clamping), reorder, duplicate, split, remove, bulk remove, and overlap prevention.
- `tests/unit/timeline.test.tsx`: tests track rendering, selection, zoom controls, and track visibility toggles.
