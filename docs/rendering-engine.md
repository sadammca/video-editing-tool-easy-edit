# Rendering Engine

## Implementation Notes

- **Render Plan Compiler**: `buildRenderPlan` (`src/lib/export/render-plan.ts`) converts a validated `ProjectComposition` + `MediaReference[]` into a `RenderPlan` and an FFmpeg argument array (`ffmpegArgs: string[]`).
- **Formats & Codecs**:
  - `mp4`: `libx264` + `aac`, `yuv420p`, `-movflags +faststart`
  - `mov`: `libx264` + `aac`, `yuv420p`
  - `webm`: `libvpx-vp9` + `libopus`, `yuv420p`
- **Resolution & Aspect Ratios**: `resolveExportDimensions` computes even dimensions for `720p`, `1080p`, `1440p`, `4k` across `16:9`, `9:16`, `1:1`, `4:5`, `4:3`.
- **Desktop Rust Runner**: `src-tauri/src/commands/export.rs` invokes `Command::new("ffmpeg").args(&args)` (no shell execution), parses `-progress pipe:1` `out_time_us=` for real percentage and ETA, writes to `Temporary/render-<jobId>.<ext>`, and atomically renames to the final output path.

## Error Handling

- Null bytes and unsafe path traversals are rejected in both TypeScript (`assertSafeRelativePath`) and Rust (`security::validate_safe_relative_path`, `validate_ffmpeg_args`).
- Browser builds return `BrowserExportService.isAvailable() === false` and never simulate rendered files.
- Desktop environments without `ffmpeg` on `PATH` return `ExportCapabilities { available: false, ffmpegInstalled: false }`.

## Testing Guidance

- `tests/unit/export-workflow.test.ts` verifies `mp4`/`mov`/`webm` render plans, custom bitrates, dimension parity, and unsafe path rejection.
- Rust unit tests in `src-tauri/src/commands/export.rs` and `src-tauri/src/security/mod.rs` require a Rust toolchain (`pnpm rust:test`).
