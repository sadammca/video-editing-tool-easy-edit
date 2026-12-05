# Project Backup System

Implemented in `src/lib/projects/project-backup-service.ts` and `BackupManagerDialog` (`src/features/projects/project-dialogs.tsx`).

## Capabilities

- **Triggers**: Manual checkpoints (`"manual"`), periodic saves (`"periodic"`), pre-migration backups before schema upgrades (`"pre-migration"`), pre-change backups before project settings dimension changes (`"major-change"`), and automatic pre-restore backups (`"pre-restore"`).
- **Storage & Deduplication**: Checkpoints live under `Projects/<id>/backups/<backupId>.json` indexed by `backups/index.json` with `createdAt`, `schemaVersion`, `description`, `reason`, `checksum`, and `sizeBytes`. Consecutive non-forced backups with matching checksums are skipped to avoid redundant duplicates.
- **Retention**: Keeps newest `retentionCount` backups (default `12`, minimum `2`) and deletes excess backup JSON files cleanly.
- **Validation & Safe Restore (`restoreProjectBackup`)**:
  1. Verifies backup existence, JSON syntax, FNV-1a checksum (`validateProjectBackup`), and `validateProjectConfig`.
  2. Snapshots the current valid `project.json` (`reason: "pre-restore"`) before replacing it.
  3. Writes the restored config safely via `saveProjectSafe` and reloads the active editor composition via `SYNC_EXTERNAL_COMPOSITION`.
