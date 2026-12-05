# Media Performance Notes

## Current strategy

- Imports run sequentially to bound decoder and memory pressure.
- Only a 64-byte header is read for validation/fingerprinting.
- Browser copies stream through the workspace API rather than keeping all files in
  React state.
- Thumbnails are capped at 320×320 and cached as JPEG in the workspace.
- Thumbnail blobs are loaded lazily by the browser (`loading="lazy"`) and their
  object URLs are revoked.
- Preview reads one URL only while its dialog is open.
- Metadata/probe/thumbnail operations have 20-second timeouts and abort support.

## Large files

Video limit is 20 GB, audio 2 GB, image 200 MB. Browser imports are real copies, so
the user pays disk space and copy time. Progress reports phases and percentages;
the UI disables duplicate import actions while busy.

## Known costs

- SHA-256 over the header plus identity metadata is cheap; this is not a full file
  content hash.
- Full project JSON is rewritten on save; project records contain metadata only.
- Availability checks run for all project media when the library mounts.
- No background worker yet; heavy decode/thumbnail work runs on the main thread.

## Future work

- Worker-based thumbnails/probing.
- Full-content hash option for stronger duplicate detection.
- Batched availability checks with cancellation.
- Unreferenced thumbnail/cache pruning.
- Native streaming copy and FFprobe backend for desktop.
