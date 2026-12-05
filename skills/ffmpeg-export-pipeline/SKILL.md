---
name: ffmpeg-export-pipeline
description: Modify FFmpeg render plan generation, export preflight checks, Tauri IPC export commands, or the Rust export runner.
---

# FFmpeg Export Pipeline

## When to Use

Use when changing export formats, resolution/aspect ratio presets, FFmpeg filter graphs, progress parsing, cancellation, or temporary file cleanup.

## Steps

1. Update `resolveExportDimensions` or `buildRenderPlan` in `src/lib/export/render-plan.ts`. Always keep output dimensions even (`% 2 === 0`) and build `ffmpegArgs` as a `string[]` array (never shell-interpolated).
2. Run validation and live availability checks via `runExportPreflight` (`src/features/export/export-workflow.ts`) before invoking `ExportService.start`.
3. Keep `BrowserExportService.isAvailable()` returning `false` unless real local rendering is supported; never fake exported files.
4. In `src-tauri/src/commands/export.rs`, validate arguments with `security::validate_ffmpeg_args`, render to `Temporary/render-<jobId>.<ext>`, parse `-progress pipe:1` (`out_time_us=`), support `cancel_export`, and clean temp files on cancel or error.
5. Verify with `tests/unit/export-workflow.test.ts` and (when Rust is installed) `pnpm rust:check && pnpm rust:test`.
