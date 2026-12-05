# Undo & Redo

## Implementation Notes

- **Store**: `editorReducer` and `EditorProvider` (`src/features/video-editor/editor-store.tsx`).
- **History Stack**: Stores immutable `ProjectComposition` snapshots (`past` and `future`), bounded to `HISTORY_LIMIT = 60` entries. Because `ProjectComposition` stores only clip/track metadata and `mediaId` references (never binary media), history snapshots stay lightweight.
- **Slider Coalescing**: `APPLY_COMPOSITION` accepts `coalesceKey` (with a `600ms` burst window) so dragging inspector sliders updates the preview live while pushing only a single undoable step.
- **Shortcuts**: `EditorToolbar` wires `Ctrl/Cmd+Z` (Undo) and `Ctrl/Cmd+Shift+Z` (Redo), ignoring inputs/textareas.

## Error Handling

- `UNDO` / `REDO` safely no-op when `past` or `future` is empty.
- `withComposition` reconciles `selectedClipId` / `selectedClipIds` and clamps `playheadMs` if an undo/redo removes or shortens clips.

## Testing Guidance

- `tests/unit/editor-store.test.tsx` tests undo/redo composition snapshots and coalesced slider history.
