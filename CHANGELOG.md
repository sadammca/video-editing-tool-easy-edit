# Changelog

All notable changes to this project are documented here.

## [0.2.0] — Multi-track timeline (Phase 11)

Status: pre-release. Browser evaluation path remains the primary supported runtime.

### Added

- Multiple video and audio tracks (up to 8 of each), with add/remove in the timeline chrome.
- Drag-to-reorder tracks via track-header grip; higher `track.order` paints above in preview and export.
- Composition schema v2 migration; `addTrack` / `removeTrack` / `reorderTracks` / `resolveTargetTrack` APIs.
- Same-track ripple pack on delete for audio and text (in addition to image/video).
- Docs: `docs/phases/PHASE-11.md`, timeline user-guide multi-track section.

### Changed

- Transitions are per-track (adjacent clips on the same track only).
- `videoClips` / `imageClips` collect clips from every matching track.
- Media library / inspectors prefer the selected matching track when adding clips.

## [0.1.0] — Sale readiness (desktop verify + PATH FFmpeg policy)

Status: pre-release. Suitable for **source/asset sale and browser evaluation**. Not a warranted paid desktop SKU while `[COPYRIGHT_HOLDER]` remains unset (see `docs/SALE-READINESS.md`).

### Added

- Desktop FFmpeg PATH policy: require FFmpeg **4.4+** with **libx264**; gate WebM on `libvpx-vp9`; surface reason strings from `export_capabilities`.
- `src-tauri/Cargo.lock`; macOS arm64 `.app` + DMG bundling; bundle `LICENSE` + `THIRD_PARTY_NOTICES.md` into app Resources.
- Sale-readiness evidence in `docs/SALE-READINESS.md`; About screen clarifies placeholder copyright + PATH FFmpeg.

### Verified

- `pnpm rust:check` / `pnpm rust:test` (14 tests), `pnpm desktop:build` on macOS arm64 with Rust 1.100.1 and Homebrew FFmpeg 9.1.
- CSP string embedded in release binary (S-8); security path/FFmpeg-arg unit tests (S-1/S-2).

### Fixed

- Layout e2e matrix: assert Export chrome is visible/disabled on empty projects (dialog open covered by export e2e).
- Background fixture in `detach-removed-media.test.ts` missing `scale`/`x`/`y`/`blur` (blocked desktop typecheck).
- Tauri icon bundling failure on `henry.w@example.net` (use `256x256.png`); bundle id `com.easyediting.desktop`.

## [0.1.0] — Phase 10 (final QA, security audit, release preparation)

Status: pre-release. **Not ready for production** (see `docs/release/final-release-audit.md`).

### Added

- Browser export with ffmpeg.wasm (MP4 and MOV) and file download, driven by the same `buildRenderPlan` as desktop (`browser-export-service.ts`, `browser-render-args.ts`, `scripts/copy-ffmpeg-core.mjs`, `scripts/prune-desktop-assets.mjs`, bundled Inter font).
- Settings "About Easy Editing" card: name, version, build, copyright/licence status (not specified), third-party notices.
- Release documentation (`docs/release/*`), user guide (`docs/user-guide/*`), `VERSION.md`, `RELEASE_NOTES.md`, release/QA/security/packaging/regression agents and skills.
- Tests: browser argument rewriting, drawtext escaping, public env, version consistency, real browser export e2e, WebM gating e2e.

### Changed

- Browser export is about 3x faster on 1080p: it uses the multi-threaded ffmpeg.wasm core (`@ffmpeg/core-mt`) when the page is cross-origin isolated (COOP/COEP headers in `next.config.ts`, web build only) and falls back to the single-threaded core otherwise. The filter graph is pinned to one thread because ffmpeg's threaded filters deadlock in the wasm core. x264 preset is now `ultrafast`; blurred-background fit renders its blur at 1/8 size.
- The renderer core (~32 MB) is downloaded with real byte progress, cached (Cache API) and prefetched when the export dialog opens. Export progress is shown as a waveform (`WaveformProgress`).
- If the renderer does not start within 30 seconds, export fails with an explanatory error instead of hanging.

### Fixed

- Editor render loop ("Maximum update depth exceeded") in `useMediaPreviewUrls` when callers passed a new array every render (trim thumbnail strip).
- Export video track was truncated (a 40 s project produced a 4 s video track) by `overlay shortest=1` and a 1 ms xfade.
- Overlay/watermark text with an apostrophe failed the whole export; `%` rendered nothing; newlines printed `n`.
- Build target and channel were wrong in production bundles (dynamic `process.env[key]`).
- Slider thumbs had no accessible name; the editor had no `main` landmark or `h1`.
- Export dialog offered browser WebM, which always crashes in the VP9 wasm encoder; it is now disabled and labelled. The dialog honours `supportedFormats`.
- Stale or false copy on Help, Settings and README.
- Rust (uncompiled, unverified): stderr drain, cancel races, `..` path check, shallow-delete guard, `open_output_location` no longer launches files.

### Changed

- Desktop static export no longer includes the 32 MB ffmpeg.wasm (`out/` 33 MB -> 1.6 MB).

### Known gaps

See `docs/release/known-limitations.md`. Release blockers: unscoped filesystem and FFmpeg-argument commands (S-1, S-2), desktop build never compiled (B-1), no installers or icons (B-5), no licence/copyright holder and a GPL ffmpeg.wasm core (B-6), no version control (B-7), no Phase 09 baselines (B-8).

## [0.1.0] — Phase 08

### Added

- Standardized per-project storage (`project.json`, `metadata.json`, `thumbnail.jpg`, `backups/`, `recovery/`, `cache/`, `exports/`, `logs/`) and workspace-level `Workspace-Settings/recent-projects.json` in `src/lib/workspace/workspace-layout.ts`.
- Project lifecycle & persistence services (`src/lib/projects/`): `ProjectValidator`, `ProjectMigrationService`, `ProjectSaveService` (atomic temp-verified writes), `ProjectBackupService` (deduplication, retention, pre-restore snapshots), `ProjectRecoveryService` (crash snapshots & inspection), `ProjectRelinkingService` (batch missing-media relinking), `ProjectHistoryService` (export history, activity log, recent tracking), and `ProjectService` / `ProjectRepository`.
- Enhanced dashboard & creation UI (`ManagedProjectsBrowser`, `ProjectCard`, `ProjectCreationDialog`, `RenameProjectDialog`, `DuplicateProjectDialog`, `DeleteProjectDialog`, `BackupManagerDialog`, `RecoveryDialog`), plus editor integration (`MissingMediaDialog`, `ProjectSettingsDialog`, save failure/recovery status badges, configurable autosave, and export history capture).
- Tauri 2 Rust storage, file, project, and workspace commands (`src-tauri/src/{storage/mod.rs,commands/files.rs,commands/projects.rs,commands/workspace.rs,lib.rs}`).
- Phase 08 unit, UI, and E2E tests (`tests/unit/project-persistence.test.ts`, `tests/unit/project-ui.test.tsx`, `tests/e2e/app.spec.ts`), 21 docs under `docs/project-management/`, 4 agent guides, and 4 reusable skills.

### Known gaps

- `cargo`, `rustc`, `ffmpeg`, and `ffprobe` are not installed in this environment, so `pnpm rust:check`, `pnpm rust:test`, and live FFmpeg video encoding remain unexecuted locally.

## [0.1.0] — Phase 07

### Added

- `VideoClip` and `EvaluatedVideoLayer` (`src/types/composition.ts`) with `track-videos` (`kind: "video"`) separating source in/out time from timeline placement.
- Integer millisecond and frame-rate math helpers (`src/lib/composition/time.ts`) and non-destructive trimming operations (`trimVideoStart`, `trimVideoEnd`, `resetVideoTrim`, `setVideoPlaybackSpeed`, `splitVideoClip`, `removeVideoSection`, `keepVideoSection`) in `src/features/trimming/`.
- Contextual `VideoTrimInspector` (`src/components/editor/video-trim-inspector.tsx`), left/right trim handles + cached video thumbnails on `Timeline`, and video timeline insertion in `MediaLibraryPanel`.
- Synchronized `VideoLayer`, `±1` frame stepping, and `PLAY_SEGMENT` out-point stopping in `PreviewStage` and `editor-store.tsx`.
- Frame-accurate `buildVideoSceneFilter` and `atempoFilters` audio synchronization in `src/lib/export/render-plan.ts`, trim validation in `validation.ts`, and `validates_trimmed_video_ffmpeg_args` in `src-tauri/src/commands/export.rs`.
- Phase 07 unit/UI/E2E tests (`tests/fixtures/sample.webm`, `tests/unit/trimming*.ts*`, `tests/e2e/app.spec.ts`) and 15 Phase 07 docs, skills, and checklists.

### Known gaps

- `cargo`, `rustc`, `ffmpeg`, and `ffprobe` are not installed in this environment, so `pnpm rust:check`, `pnpm rust:test`, and live FFmpeg video encoding remain unexecuted locally.

## [0.1.0] — Phase 06

### Added

- Integrated Watermark tool (`WatermarkInspector`) and `track-watermarks` (`kind: "watermark"`) supporting image (`png`/`jpg`/`jpeg`/`webp`), transparent logo, and text watermarks inside the single `/editor?project=<id>` surface.
- Output-dimension coordinate calculator `computeWatermarkBox` (`src/lib/composition/watermark.ts`) across 7 predefined alignments, horizontal/vertical margins, and custom X/Y positioning shared between `PreviewStage` and FFmpeg export.
- Interactive `WatermarkLayers` preview rendering with blend modes, rotation, opacity, selection outline, drag positioning, and corner resize handles.
- Simultaneous multi-layer watermark support in `timeline.ts`, `evaluation.ts`, and `validation.ts`.
- Local workspace preset management (`src/features/watermark/watermark-preset-service.ts` persisting to `Workspace-Settings/watermark-presets.json`) and optional `BatchWatermarkDialog` / `batch-watermark-service.ts` reusing `buildVideoWatermarkRenderPlan`.
- FFmpeg watermark filter builder (`appendWatermarkFilters`), Rust workspace file IPC commands (`src-tauri/src/commands/files.rs`), and Phase 06 unit/UI/E2E tests and docs.

### Known gaps

- `cargo`, `rustc`, `ffmpeg`, and `ffprobe` are not installed in this environment, so `pnpm rust:check`, `pnpm rust:test`, and live FFmpeg video encoding remain unexecuted locally.

## [0.1.0] — Phase 05

### Added

- Complete Image-to-Video editing workflow inside `/editor?project=<id>` with 9 tools (`Media Library`, `Image Editing`, `Trim & Duration`, `Logo & Branding`, `Text & Overlays`, `Audio Editing`, `Background`, `Animation & Transitions`, `Export`).
- Versioned `ProjectComposition` model (`src/types/composition.ts`), schema migration, validation, and five-track timeline (`Images`, `Audio`, `Text`, `Shapes`, `Logos`).
- Deterministic animation engine (`src/lib/composition/animation.ts`) with Ken Burns, Pan, Motion, and Custom Pan & Zoom presets, easing, speed, and duration controls.
- Background management (solid color, image, looping video, cover/contain/blur fit modes), Logo & Branding (7 alignments, margins, all-scene or per-scene targeting), Text & Shape overlays, Audio fades/trimming, and scene transitions (`fade`, `crossfade`, `slide-left`, `slide-right`, `zoom`).
- Synchronized real-time `PreviewStage` with windowed `useMediaPreviewUrls` caching, playback speed, preview zoom, and missing/decode error reporting.
- Deterministic FFmpeg `RenderPlan` compiler (`src/lib/export/render-plan.ts`), preflight workflow (`src/features/export/export-workflow.ts`), enhanced `ExportDialog`, `DesktopExportService`, and Tauri 2 Rust export backend (`src-tauri/src/commands/export.rs`).
- Phase 05 unit, component integration, and Playwright E2E tests plus full Phase 05 documentation, agent instructions, and reusable skills.

### Fixed

- Preserved `ProjectConfig.composition` across workspace reads in `BrowserProjectStore.normalizeProject`.
- Fixed canvas-relative positioning for `TextLayer`/`ShapeLayer`, edge-offset margin parity for `LogoLayer`, `previewZoom` scaling, and `PLAY` preview trigger behavior.
- Added slider undo coalescing (`coalesceKey`) and image-track gap compaction on clip removal.

### Known gaps

- `cargo`, `rustc`, `ffmpeg`, and `ffprobe` are not installed in this environment, so `pnpm rust:check`, `pnpm rust:test`, and live FFmpeg video encoding remain unexecuted locally.

## [0.1.0] — Phase 04

### Added

- Browser workspace in OPFS with optional File System Access folder and canonical
  PascalCase layout.
- Persisted projects at `Projects/<id>/project.json`, loaded by `ProjectsProvider`.
- Validated local media import (extension/MIME/signature/size), browser metadata,
  duplicate fingerprints, tracked temp staging, managed copies and cached thumbnails.
- Media library with search, categories, sort, grid/list, multi-select, details,
  preview, relink, missing badge and remove-reference.
- Missing-media detection and relink that preserves the stable media id.
- Settings cleanup for manifest-tracked temporary files.
- Media/workspace/security/testing docs and media e2e fixtures.

### Changed

- Browser workspace is no longer a labelled non-persistent preview.
- Project creation now waits for a real local JSON write and surfaces failures.
- Extended file/media contracts for binary I/O, availability, preview and relink.
- Desktop adapter returns explicit unavailable media responses (no Rust backend).

### Known gaps

- No Rust/Tauri backend, FFmpeg/FFprobe, trimming, rendering or export.
- Browser metadata cannot provide frame rate, codecs, sample rate or channels.
- `pnpm rust:check` / `pnpm rust:test` were not run (no Rust toolchain).

## [0.1.0] — Phase 03

### Added

- Dark design system with tokens for palette, layout, radius, elevation, motion
  and z-index (`src/app/globals.css`).
- Full UI primitive set built on Radix: button, card, badge, input, textarea,
  label, dialog, select, slider, switch, tabs, dropdown menu, tooltip,
  separator, scroll area.
- Application shell with collapsible sidebar, topbar, page header, dashboard,
  projects, settings, help, loading, error and not-found screens.
- Project creation dialog with aspect/resolution/FPS options, validation and
  computed canvas dimensions; session-only project store.
- Single editor surface: toolbar, eight-tool rail, preview stage, per-tool
  inspector, four-track timeline, playhead, track visibility/lock and zoom.
- Vitest setup with 21 unit/component tests and Playwright coverage for the
  dashboard, project creation, editor and settings/help.

### Changed

- Upgraded to the installed Next.js 16, React 19, Tailwind 4, TypeScript 6 and
  pnpm 12 toolchain; replaced `tailwind.config.ts` with CSS-first tokens.
- Replaced dynamic `/editor/[projectId]` and `/projects/[projectId]` routes with
  static-export-compatible query parameter routes.
- Removed deprecated `baseUrl` from TypeScript config.

### Known gaps

- No persistence, media processing, rendering or export.
- Browser workspace is a labelled preview only.
- Tauri Rust source/capabilities are not implemented; Rust checks were not run.
