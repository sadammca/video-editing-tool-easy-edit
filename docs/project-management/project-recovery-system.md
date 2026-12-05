# Project Recovery System

Implemented in `src/lib/projects/project-recovery-service.ts`.

## Snapshot Structure (`Projects/<id>/recovery/snapshot.json`)

Each `ProjectRecoverySnapshot` records `projectId`, `savedAt`, `projectUpdatedAt`, `schemaVersion`, `checksum` (computed over serialized `config`), `reason` (`"editing" | "interrupted-save"`), and `config`.

## Core Functions

- `saveRecoverySnapshot`: Deduplicates unchanged checksums before writing `recovery/snapshot.json` during unsaved editing bursts (`EditorProvider` -> `EditorShell`).
- `inspectRecoverySnapshot`: Validates JSON, verifies the embedded payload checksum + `validateProjectConfig`, compares `savedAt` against `savedProject.updatedAt`, and builds `summaryDiff` (`savedUpdatedAt`, `recoverySavedAt`, `recoveryClipCount`, `recoveryDurationMs`).
- `listWorkspaceRecoveries`: Scans `Projects/*/recovery/snapshot.json` across the workspace so dashboard screens can surface recovery alerts even before opening a specific project.
- `restoreRecoverySnapshot`: Snapshots current `project.json` as `"pre-restore"` backup, validates and writes recovered state via `saveProjectSafe`, and deletes `snapshot.json` ONLY after the save succeeds.
- `dismissRecoverySnapshot`: Removes `snapshot.json` cleanly when explicitly ignored by the user.
