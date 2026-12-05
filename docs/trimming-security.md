# Trimming Security

## Invariants

- **Original Media Preserved**: Source video files are read-only inputs during preview and export; trimming and section deletion never modify or delete user media.
- **Path Safety**: `resolveMediaPath` validates workspace-relative paths via `assertSafeRelativePath`; Rust `security::validate_ffmpeg_args` rejects null bytes and unsafe paths.
- **No Arbitrary Shell Execution**: `src-tauri/src/commands/export.rs` passes `ffmpegArgs` directly to `Command::new("ffmpeg").args(&args)`.
- **Atomic Output & Cleanup**: Renders write to `Temporary/render-<jobId>.<ext>`, atomically rename on completion, and clean temp files via `remove_temp_file_safe` on cancellation or failure.
