# Phase 05 Testing Guide

## Automated Test Suites

### Unit & Component Integration (Vitest + React Testing Library)

- `tests/unit/composition.test.ts`: timeline operations (add, remove, bulk remove, move, reorder, resize, duplicate, split, negative duration clamping, transition clamping), all 13 animation presets + custom pan/zoom + easing/speed/reset, composition evaluation (transitions, logos, text, shapes, audio fades), schema migration, and validation.
- `tests/unit/export-workflow.test.ts`: export dimensions across aspect ratios/resolutions, `mp4`/`mov`/`webm` FFmpeg render plan compilation, unsafe path rejection, live missing-media preflight, progress polling, ETA calculation, and completion/failure handling.
- `tests/unit/editor-ui.test.tsx`: `PreviewStage`, `PropertiesPanel`, and `ExportDialog` integration with mocked `ExportService` progress and cancellation.
- `tests/unit/editor-store.test.tsx`: store initialization, tool/clip selection, multi-select, `PLAY`, `TICK` clamping, undo/redo, and coalesced slider history.
- `tests/unit/timeline.test.tsx`: timeline tracks, clip selection, zoom controls, track visibility.
- `tests/unit/{format,path,project-validation,media-validation,media-import}.test.ts`: Phase 03/04 utilities and media import pipeline.

### End-to-End (Playwright + Chromium)

- `tests/e2e/app.spec.ts`:
  - Dashboard shell
  - Project creation -> editor route
  - Full Image-to-Video workflow (multi-image + audio import using `tests/fixtures/{sample.png,sample-2.png,sample.wav}`, timeline insertion, text overlay, background, logo branding, animation/transition, playback, save + reload persistence, export validation)
  - Settings & Help routes
  - Media persistence & deduplication
  - Missing media detection & relinking

## Tests Requiring Native Desktop Runtime / Real Media Codecs

The following checks cannot execute in this environment because `cargo`/`rustc` and `ffmpeg`/`ffprobe` binaries are not installed here:

1. `pnpm rust:check` (`cargo check --manifest-path src-tauri/Cargo.toml`)
2. `pnpm rust:test` (`cargo test --manifest-path src-tauri/Cargo.toml`) — tests `security::tests`, `workspace::tests`, `storage::tests`, and `commands::export::tests` (`parse_progress_line`).
3. Live FFmpeg video encoding (`mp4` H.264/AAC, `mov` H.264/AAC, `webm` VP9/Opus) inside the Tauri desktop app (`pnpm desktop:dev`).
