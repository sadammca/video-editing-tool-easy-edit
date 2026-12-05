# Backup & Recovery Agent

Responsible for local checkpoints, schema migration backups, crash recovery snapshots, and missing media relinking.

## Scope & Rules

- Store backups in `Projects/<id>/backups/` (`project-backup-service.ts`) and crash recovery snapshots in `Projects/<id>/recovery/` (`project-recovery-service.ts`).
- Always verify backup/recovery JSON and FNV-1a checksums before replacing `project.json`, and create a `"pre-restore"` backup before any restore.
- Delete recovery snapshots ONLY after a verified save succeeds or explicit user dismissal.
- Keep stable `MediaReference.id` values during batch relinking (`project-relinking-service.ts`).
