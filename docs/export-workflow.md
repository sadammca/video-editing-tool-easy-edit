# Export Workflow

## Implementation Notes

- **Orchestrator**: `src/features/export/export-workflow.ts` (`runExportPreflight`, `startExportWorkflow`, `estimateRemainingSeconds`, `buildExportFilename`).
- **UI**: `ExportDialog` (`src/components/editor/export-dialog.tsx`) and `ExportInspector` (`src/components/editor/properties-panel.tsx`).
- **12-Step Pipeline**:
  1. Validate project & composition (`validateComposition`).
  2. Validate all referenced media kinds.
  3. Check live file availability (`mediaService.checkAvailability`).
  4. Validate timeline duration (`durationMs > 0`).
  5. Validate export configuration (format, resolution, aspect ratio, FPS, quality/bitrate).
  6. Prepare temporary render target (`Temporary/render-<jobId>.<ext>` in Rust).
  7. Start rendering via `ExportService.start`.
  8. Display real progress percentage, stage, and ETA (`estimateRemainingSeconds`).
  9. Support cancellation (`ExportService.cancel` kills child process).
  10. Surface explicit failure messages.
  11. Atomically rename completed output to the selected destination (`Exports/<filename>`).
  12. Clean temporary render files via `remove_temp_file_safe`.

## Error Handling

- Missing media, empty timelines, or invalid custom bitrates (`< 100 kbps`) block export with actionable issue lists.
- Cancelled or failed renders remove partial temporary files and restore the dialog to idle.
- In the browser runtime Start Export renders with ffmpeg.wasm (see "Browser renderer" below). It is only disabled when `WebAssembly` is unavailable.

## Browser renderer (ffmpeg.wasm)

The browser adapter (`src/lib/platform/browser/browser-export-service.ts`) runs the **same** `buildRenderPlan` filter graph as desktop, inside the tab.

- **Packages**: `@ffmpeg/ffmpeg` 0.12.15, `@ffmpeg/util` 0.12.2, `@ffmpeg/core` 0.12.10, `@ffmpeg/core-mt` 0.12.10. `scripts/copy-ffmpeg-core.mjs` (from `postinstall` and again before `next build`) copies the cores and worker library into `public/ffmpeg/` and `public/ffmpeg-mt/`; those copies are git-ignored and excluded from lint. Running the copy during `build` avoids Vercel 404s when install scripts are skipped after a cache restore. `scripts/prune-desktop-assets.mjs` removes `out/ffmpeg` from the desktop static export (about 32 MB). Web builds set COOP/COEP so the multi-threaded core can use SharedArrayBuffer.
- **Loading**: `@ffmpeg/ffmpeg` is imported at runtime from `/ffmpeg/lib/index.js` (not bundled) because the bundler cannot resolve its worker URL.
- **Arguments**: `prepareBrowserFfmpegArgs` (`src/lib/export/browser-render-args.ts`) rewrites inputs to virtual `in_<i>.<ext>` files, strips `-progress pipe:1` / `-nostats`, and throws if any `-i` does not match the plan. The font is `public/ffmpeg/fonts/Inter-Regular.ttf` (SIL OFL 1.1), passed with `fontfile`; x264 uses `-preset veryfast`.
- **Progress**: from the ffmpeg.wasm `progress` event and the `time=` log lines. **Cancel** terminates the worker and revokes the object URL.
- **Output**: a `Blob` is exposed as `ExportProgress.downloadUrl`. The dialog downloads it once automatically, shows a Download button, and revokes the URL when closed. A copy is also saved to the workspace `Exports/` folder (OPFS or chosen folder) on a best-effort basis.
- **Limits**: renders in memory on one thread. `browserRenderLoadWarning` warns for 4K, timelines over 5 minutes, or very large pixel-seconds. Measured speed is in `docs/release/final-release-audit.md`.
- **Not supported**: batch watermark (`compositionOnly` flag disables it in the browser).

## Text escaping

Overlay and watermark text is passed to `drawtext` as `text='<escapeDrawtext(text)>'` with `expansion=none`. An apostrophe is written `'\\\''`, newlines stay real newlines, and `%` / `\` are drawn literally. Before this fix (Phase 10, defect D-02) an apostrophe failed the whole export and `%` rendered nothing.

## Testing Guidance

- `tests/unit/export-workflow.test.ts`: tests preflight live missing-media detection, progress polling, ETA calculation, completion, and failure.
- `tests/unit/editor-ui.test.tsx`: tests `ExportDialog` validation, mocked progress, and cancellation.
- `tests/e2e/app.spec.ts`: verifies the export dialog in browser mode (browser-renderer notice, Start export enabled).
- `tests/unit/browser-render-args.test.ts` and `tests/unit/drawtext-escaping.test.ts`: browser argument rewriting and text escaping.
