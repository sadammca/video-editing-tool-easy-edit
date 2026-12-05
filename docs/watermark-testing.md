# Watermark Testing

## Automated Coverage

- **Unit & Engine Tests** (`tests/unit/watermark.test.ts`):
  - All 7 alignments and custom X/Y coordinates against output dimensions (`computeWatermarkBox`)
  - Simultaneous multiple watermark layers, move, resize, duplicate, remove, and interval vs full-video timing
  - Format validation (`png`/`jpg`/`jpeg`/`webp` vs `.gif`), empty text, invalid opacity, unsupported font warning, JSON round-trip persistence
  - FFmpeg filter generation (`format=rgba`, `rotate=`, `colorchannelmixer`, `overlay=`, `drawbox=`, `drawtext=`, audio sync) and standalone `buildVideoWatermarkRenderPlan`
  - Preset CRUD & persistence via `MemoryFileService`
  - Batch file validation, sequential job execution, failure handling, and cancellation
- **UI Integration Tests** (`tests/unit/watermark-ui.test.tsx`):
  - `WatermarkInspector` + `PreviewStage` (text & logo watermarks, live preview, preset save, multiple layers, resize handle)
  - `BatchWatermarkDialog` (video upload, progress, completion summary)
- **Playwright E2E** (`tests/e2e/app.spec.ts`):
  - Watermark tool navigation, adding text watermark, saving preset, saving project, and verifying persistence across `page.reload()`

## Native Commands Not Run Here

`pnpm rust:check` and `pnpm rust:test` (including `validates_watermark_ffmpeg_args` in `src-tauri/src/commands/export.rs`) and live FFmpeg binary rendering require Rust and FFmpeg toolchains not installed in this environment.
