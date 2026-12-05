# Watermark Security & Performance

## Security

- **Asset Validation**: Image/logo watermarks must pass Phase 04 `validateMediaCandidate` (extension/MIME/signature/size) and watermark format restriction (`png`, `jpg`, `jpeg`, `webp`).
- **Path Safety**: `assertSafeRelativePath` (TypeScript) and `security::validate_safe_relative_path` / `validate_ffmpeg_args` (Rust) reject `..`, root paths, drive prefixes, and null bytes.
- **No Shell Execution**: FFmpeg runs strictly via `Command::new("ffmpeg").args(&validated_args)` in `src-tauri/src/commands/export.rs`.
- **No Binary Blobs in JSON**: `project.json` and `watermark-presets.json` store `mediaId` references only.

## Performance & Resource Cleanup

- Windowed `useMediaPreviewUrls(project.mediaItems, neededIds)` resolves Object URLs only for visible/active assets and revokes unused URLs.
- Slider drags and preview dragging use `coalesceKey` to avoid duplicating undo history.
- Batch jobs run sequentially with cancellation (`AbortSignal` + child kill) and Rust temp file cleanup (`remove_temp_file_safe`).
