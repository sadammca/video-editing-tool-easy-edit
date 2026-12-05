# Code Review Checklist

Use this for every change that touches the UI foundation.

## Architecture

- [ ] Feature code lives under `src/features/<feature>`, not in routes.
- [ ] Reusable UI lives in `src/components/ui`; layout in `src/components/layout`.
- [ ] No dynamic route segments added; static export must keep working.
- [ ] No second editor application, no separate trim/watermark app.
- [ ] Native-only calls go through the platform abstraction and fail loudly in
      the browser.

## Design system

- [ ] Colors, spacing, radius and motion use tokens or Tailwind utilities.
- [ ] No raw hex values in components.
- [ ] Icon-only controls have `aria-label`; toggles expose `aria-pressed`.
- [ ] Focus-visible state is preserved.
- [ ] Empty, loading, error and disabled states are explicit.

## Media and persistence

- [ ] Media paths use `assertSafeRelativePath`; no `..`, absolute or drive paths.
- [ ] Import validates extension, MIME, signature and size before writing.
- [ ] Binary media is never stored in React state or project JSON.
- [ ] Temp files are manifest-tracked; cleanup never deletes unknown files.
- [ ] Removing a reference never deletes the user's original media.
- [ ] Unavailable metadata is `null` and shown as "Not available".
- [ ] Missing media is detected and relinked with a stable id.
- [ ] Object URLs are revoked; thumbnails/previews handle loading and errors.
- [ ] Browser workspace is labelled "Browser storage"/"Browser folder", not native.

## Honesty

- [ ] Unimplemented features are disabled and labelled.
- [ ] No fake export, rendering, upload, account or cloud behavior.
- [ ] UI does not claim persistence that does not exist.
- [ ] Browser workspace is labelled and distinct from a native workspace.
- [ ] Desktop media does not claim success without the Rust backend.

## Phase 05 Composition & Rendering

- [x] Composition model (`ProjectComposition`) is versioned, validated, and persisted in `project.json`.
- [x] Preview (`evaluateComposition`) and export (`buildRenderPlan`) share deterministic animation/transition/audio logic.
- [x] Timeline prevents negative durations, overlaps, and invalid transitions on short clips.
- [x] FFmpeg commands use safe `string[]` argument arrays; Rust validates paths and cleans temp render files.
- [x] Undo/redo snapshots contain composition metadata only and coalesce slider drags.
- [x] Windowed preview URL resolution avoids holding unused full-resolution images in memory.

## Phase 06 Watermark & Branding

- [x] Image (`png`/`jpg`/`jpeg`/`webp`), transparent logo, and text watermarks share `ProjectComposition` and `track-watermarks`.
- [x] `computeWatermarkBox` drives both `PreviewStage` (`WatermarkLayers`) and FFmpeg (`appendWatermarkFilters`) using output composition dimensions.
- [x] Multiple simultaneous watermark layers, timeline timing (`applyToEntireVideo` or interval), preview drag/resize, and per-clip visibility/lock work.
- [x] Local presets (`Workspace-Settings/watermark-presets.json`) store media references only, never binary assets.
- [x] Optional batch watermark workflow reuses `buildVideoWatermarkRenderPlan` and `ExportService` without duplicating rendering logic.

## Phase 07 Video Trimming & Clip Editing

- [x] `VideoClip` clearly separates source time (`sourceInMs..sourceOutMs`) from timeline time (`startMs..endOfClip`).
- [x] Trimming, splitting, section removal, and section keeping are non-destructive and never alter original media.
- [x] Frame stepping and millisecond parsing use integer math (`src/lib/composition/time.ts`).
- [x] `PreviewStage` (`VideoLayer` + `PLAY_SEGMENT`) and `buildRenderPlan` (`buildVideoSceneFilter` + `atempoFilters`) stay synchronized.
- [x] Unsupported features (such as reverse playback) are not falsely exposed.

## Phase 08 Project Management & Persistence

- [x] Reuses existing `ProjectsProvider`, `PlatformService`, `FileService`, `WorkspaceLayout`, and `ProjectComposition` without duplicate services or cloud/auth logic.
- [x] Per-project layout (`project.json`, `metadata.json`, `thumbnail.jpg`, `backups/`, `recovery/`, `cache/`, `exports/`, `logs/`) writes atomically via verified temp-file replacement (`saveProjectSafe` / Rust `write_atomic_text`).
- [x] Schema v2 validation (`validateProjectConfig`) rejects unsafe paths, binary `data:` URLs, and unsupported future versions while migrating v1 payloads safely after a `"pre-migration"` backup.
- [x] Rename, duplicate, archive/restore, recent history, confirmation-gated delete, backup/restore, crash recovery, batch missing-media relinking, editable project settings, and export history work locally without deleting original media or exports.
- [x] Tauri commands (`src-tauri/src/commands/{files,projects,workspace}.rs`) enforce path checks and prefix bounds.

## Verification

- [x] `pnpm typecheck` (`npm run typecheck`)
- [x] `pnpm lint` (`npm run lint`, 0 errors)
- [x] `./node_modules/.bin/vitest run` (16 files, 76 tests)
- [x] `./node_modules/.bin/playwright test` (8 Chromium E2E tests)
- [x] `./node_modules/.bin/next build --webpack` & `BUILD_TARGET=desktop` static export
- [ ] `pnpm rust:check` & `pnpm rust:test` — not run (no Rust toolchain installed in this environment)

## Current status (Phase 08)

TypeScript, ESLint, Vitest (76 tests), Playwright E2E (8 tests), and Next.js web/desktop builds pass. Rust/Tauri checks (`pnpm rust:check`, `pnpm rust:test`) and live FFmpeg encoding were not executed because `cargo`, `rustc`, and `ffmpeg` are not installed on this machine. See `docs/project-management/phase-08-completion-report.md`.

## Phase 10 — Release, QA and security

- [ ] Changes keep `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build` and `pnpm build:desktop` green; temporary probe specs are not committed.
- [ ] Version changes touch `package.json`, `Cargo.toml`, `tauri.conf.json` and `src/config/app.ts` together, with `VERSION.md` and `CHANGELOG.md` updated.
- [ ] Client env access uses static `process.env.NEXT_PUBLIC_*`; build-time flags were verified in the produced bundle.
- [ ] User text in FFmpeg filters goes through `escapeDrawtext`; special characters (`'`, `%`, `:`, `\`, newline) are covered by tests.
- [ ] New Tauri commands validate paths with `Path::components()`, are scoped to the workspace or approved paths, never launch user files, and never pass webview-supplied strings to FFmpeg unvalidated.
- [ ] Exports were verified by per-track duration, playback and a sampled frame, including media without audio.
- [ ] No new network access, accounts, telemetry or upload; privacy doc still true.
- [ ] Unsupported capability (for example browser WebM) is disabled and labelled, not offered then failed.
- [ ] Copy on Help, Settings, README and release notes matches behaviour.
- [ ] Anything not run (Rust, desktop, other browsers) is marked "unverified".

### Correction to the Phase 08 checklist

The Phase 08 line "Tauri commands ... enforce path checks and prefix bounds" is only partly true: commands reject `..`, but they do not scope paths to the workspace. See `docs/release/security-audit.md` S-1.

