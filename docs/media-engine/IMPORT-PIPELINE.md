# Media Import Pipeline

Implementation: `src/lib/media/media-import-service.ts`.

## Steps per file

1. **Header read** — up to 64 bytes through `MediaService.readHeader`.
2. **Validation** — extension, MIME, signature, empty file and per-kind size cap.
3. **Fingerprint** — SHA-256 when `crypto.subtle` exists, deterministic FNV fallback.
4. **Duplicate check** — compares against existing project references; duplicate
   imports are skipped and reported, not silently merged.
5. **Probe** — browser decodes image/video/audio metadata. Probe failure does not
   discard a valid stored file; it adds an explicit warning.
6. **Stable ID** — generated once and used for the file name and thumbnail key.
7. **Staging** — the file is recorded in `Temporary/.videostudio-temp.json`, then
   copied to `Temporary/import-<id>.<ext>`.
8. **Commit** — copy from temp to `Imports/<Images|Videos|Audio>/<id>.<ext>`.
9. **Thumbnail** — generated and written when supported.
10. **Cleanup** — temp file is deleted and untracked. On failure, tracked temp
    files are removed best-effort.
11. **Save** — references are appended to `project.json` through the project store.

## Outcomes

The import returns imported, skipped and failed lists. The media library shows a
summary and per-file failure text. Import continues with other files after a
single failure unless the user aborts.

## Browser copies

Browser file inputs do not grant durable path access, so browser imports are
explicit workspace copies. This is documented in the UI. Desktop is designed to
reference originals when its Rust backend is implemented.

## Limits

See `VALIDATION.md`. Imports are sequential to avoid many concurrent decoders and
large memory spikes.

## Cancellation

An `AbortSignal` stops the current copy/probe path. Tracked temp files are removed
best-effort; committed references are only saved after the whole batch returns.
