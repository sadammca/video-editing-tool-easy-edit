# Project Management & Persistence Testing

## Test Suites

- `tests/unit/project-validation.test.ts` (`7` tests): Project draft validation rules and even-rounded aspect/resolution dimensions.
- `tests/unit/project-persistence.test.ts` (`8` tests): Uses `MemoryFileService` and fault injection (`FaultyWriteFileService`) to cover:
  - Standardized folder initialization, invalid name/duplicate name rejection, lightweight summary listing.
  - Atomic temp-first saves, concurrent write queueing, disk-full (`ENOSPC`) preservation of last valid `project.json`, truncated temp-file verification failure, and stale `.tmp` cleanup.
  - Unsupported schema rejection (`v99`), traversal ID rejection (`../escape`), and automatic `v1 -> v2` migration with pre-migration backups.
  - Rename, duplicate without binary copying, archive/restore, recent list tracking/clearing, and safe deletion leaving original media & exports intact.
  - Backup deduplication, retention cap enforcement, checksum corruption detection, and pre-restore backup creation.
  - Crash recovery snapshot creation, diff inspection, restoration cleanup, and explicit dismissal.
  - Missing image/video/audio detection, incompatible replacement type rejection, and batch relinking keeping stable IDs.
  - Project settings resizing + pre-change backup and export history recording.
- `tests/unit/project-ui.test.tsx` (`3` tests): React Testing Library checks for archive/search filtering, delete confirmation wording, `RecoveryDialog`, `ProjectSettingsDialog`, and `saveStatus: "error"` handling.
- `tests/e2e/app.spec.ts` (`8` tests total including Phase 04–07 regressions and Phase 08 lifecycle): Creates project, creates manual backup in editor, updates project settings, renames, duplicates, archives, restores, and deletes with confirmation in Chromium.

## Verification Commands Executed

- `npm run typecheck` (`tsc --noEmit`): 0 errors.
- `npm run lint` (`eslint .`): 0 errors (8 pre-existing `@next/next/no-img-element` warnings in `preview-stage.tsx`).
- `./node_modules/.bin/vitest run`: 16 test files, 76 tests passing.
- `./node_modules/.bin/next build --webpack` & `BUILD_TARGET=desktop`: Passed static exports.
- `./node_modules/.bin/playwright test`: 8 Chromium E2E tests passing.
- `pnpm rust:check` / `pnpm rust:test` & live binary FFmpeg exports: Not executed locally because `cargo`, `rustc`, `ffmpeg`, and `ffprobe` are not installed in this environment.
