# Crash Recovery Workflow

End-to-end crash protection across `EditorProvider`, `EditorShell`, `ManagedProjectsBrowser`, and `RecoveryDialog`:

1. While editing an unsaved project in `EditorShell`, `EditorProvider` writes a debounced recovery snapshot (`recovery/snapshot.json`) separately from `project.json`.
2. When a manual or automatic save succeeds cleanly via `saveProjectSafe`, `EditorShell` removes `recovery/snapshot.json` via `dismissRecovery`.
3. If the app closes unexpectedly, crashes, or an edit remains unsaved before exit, `recovery/snapshot.json` remains on disk alongside the untouched last valid `project.json`.
4. On reopening the Dashboard/Projects screen (`listWorkspaceRecoveries`) or opening the project (`EditorShell` -> `openProject`), Video Studio compares timestamps and validates the snapshot checksum.
5. `RecoveryDialog` presents the comparison (`Last valid save` vs `Recovery snapshot`, clip count, timeline duration), lets the user inspect the raw snapshot JSON summary, and offers **Restore unsaved work** (saving a pre-restore backup first) or **Ignore & discard**.
6. Valid `project.json` is never overwritten automatically without validation and user confirmation.
