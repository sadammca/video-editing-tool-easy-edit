# Project Save and Autosave

Implemented across `EditorProvider` (`src/features/video-editor/editor-store.tsx`), `EditorToolbar` (`src/components/editor/editor-toolbar.tsx`), and `saveProjectSafe` (`src/lib/projects/project-save-service.ts`).

## Save Workflow

- **Manual Save**: Save button and `Ctrl/Cmd+S` keyboard shortcut invoke `saveNow()` (`performSave("saved")`).
- **Debounced Autosave**: Composition changes mark `saveStatus: "unsaved"` and schedule a debounced autosave (`projectSettings.autosaveIntervalMs`, defaulting to `900ms`, configurable up to `5000ms`), avoiding redundant keystroke writes.
- **Concurrent Write Protection**: `savingRef` / `pendingSaveRef` in `EditorProvider` plus the per-project queue `enqueueProjectWrite` in `saveProjectSafe` prevent overlapping saves.
- **Accurate Save Status**: `SaveStatus` reports `"saved"` (`Saved`), `"saving"` (`Saving…`), `"unsaved"` (`Unsaved changes`), `"error"` (`Save failed` on error with explicit error message), and `"recovery"` (`Recovery available`). On save success, `EditorShell` clears the editing recovery snapshot via `dismissRecovery`.
