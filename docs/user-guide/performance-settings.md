# Performance

**There are no performance settings** (no proxy, cache or quality toggles) in this version.

What affects speed:

- **Export resolution and length.** In-browser export uses several CPU threads when the page is cross-origin isolated (web build over `pnpm dev`/`pnpm start`, Chromium/Firefox) and one thread otherwise (desktop static build, unsupported browsers). Use 720p to test, then 1080p for the final file.
- **Number of image scenes and overlays.** More overlays add rendering work.
- **Browser memory.** The in-browser renderer has about a 2 GB limit; 4K or very long timelines can fail.
- **Large video files.** They are read fully into memory for in-browser export.
- Keep the tab visible and open while exporting. Background tabs may be throttled by the browser.

The editor keeps previews light by loading media only for nearby scenes.
