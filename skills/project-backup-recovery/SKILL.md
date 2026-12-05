# Skill: Project Backup & Recovery

## Purpose
Maintain reliable local checkpoints, crash recovery snapshots, and batch missing-media relinking without losing user work.

## When to use
Use when modifying `Projects/<id>/backups/`, `Projects/<id>/recovery/`, `RecoveryDialog`, `BackupManagerDialog`, or `MissingMediaDialog`.

## Required context
- Read `docs/project-management/{project-backup-system,project-recovery-system,crash-recovery-workflow,media-relinking}.md`.
- Inspect `src/lib/projects/{project-backup-service,project-recovery-service,project-relinking-service}.ts`.

## Implementation instructions
1. Compute payload checksums (`computeChecksum`) and deduplicate unchanged periodic backups/recovery snapshots.
2. Enforce retention pruning in `createProjectBackup` while retaining minimum safety history and `"pre-restore"` checkpoints.
3. Validate backup/recovery JSON, checksums, and schemas before replacing `project.json`; always back up the current valid project first.
4. Remove `recovery/snapshot.json` ONLY after a successful restore, successful normal save, or explicit user dismissal.
5. During missing-media relinking, validate matching `MediaKind` (`validateRelinkReplacementType`) and keep existing `MediaReference.id` values stable.

## Files and modules to inspect
- `src/lib/projects/{project-backup-service,project-recovery-service,project-relinking-service}.ts`
- `src/features/projects/project-dialogs.tsx`
- `src/components/editor/{editor-shell,missing-media-dialog}.tsx`

## Coding standards
- Never overwrite a valid project automatically with unverified recovery data.
- Never modify or delete original user media files.

## Testing requirements
- Test checksum mismatch rejection, retention pruning, pre-restore snapshot creation, recovery restore/dismissal, and batch relinking in `tests/unit/project-persistence.test.ts`.

## Common mistakes
- Deleting `recovery/snapshot.json` before `saveProjectSafe` succeeds.
- Allowing an audio or image file to relink over a video clip ID.

## Completion checklist
- [ ] Backups validate cleanly and snapshot current state before restoring.
- [ ] Crash recovery surfaces diff metadata and cleans up only after commit/dismiss.
- [ ] Missing media relinking preserves clip IDs and timeline synchronization.
