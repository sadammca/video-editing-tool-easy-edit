# Project Management Overview

Phase 08 standardizes local-first project persistence and management across browser (OPFS / File System Access) and desktop (Tauri 2 / Rust) workspaces without accounts, authentication, or cloud storage.

## Core Services (`src/lib/projects/`)

- `ProjectService` & `ProjectRepository` (`project-service.ts`): Create, open, rename, duplicate, archive/restore, safely delete, and list project summaries (`metadata.json`).
- `validateProjectConfig` & `computeChecksum` (`project-validator.ts`): Schema, path-traversal, and data-URL checks plus FNV-1a integrity hashes.
- `migrateProjectConfig` (`project-migration.ts`): Upgrades legacy v0/v1 projects to `PROJECT_SCHEMA_VERSION = 2` with pre-migration backups.
- `saveProjectSafe` (`project-save-service.ts`): Serializes writes per `projectId`, verifies temporary files before replacement, and updates `metadata.json` and `logs/activity.json`.
- `createProjectBackup` / `restoreProjectBackup` (`project-backup-service.ts`): Deduplicated local checkpoints with retention pruning and pre-restore snapshots.
- `saveRecoverySnapshot` / `restoreRecoverySnapshot` (`project-recovery-service.ts`): Crash recovery snapshots and inspection diffs.
- `detectMissingProjectMedia` / `batchRelinkProjectMedia` (`project-relinking-service.ts`): Detects missing media items and relinks while preserving stable media IDs.
- `recordExportHistory` / `listRecentProjects` (`project-history-service.ts`): Tracks recent opens (`Workspace-Settings/recent-projects.json`), activity logs, and per-project export records.
