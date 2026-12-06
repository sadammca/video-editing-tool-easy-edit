# Demo project — duration-verified sample export

Use this recipe to produce a buyer demo clip. **A file existing is not enough** — parse track durations and play a frame (per project release rules).

## Recipe (browser)

1. `pnpm install && pnpm dev`
2. Open `/projects` → New project  
   - Name: `Sale Demo`  
   - Aspect: 16:9 · Resolution: 720p · FPS: 30  
3. Media Library → import:
   - One still image (JPG/PNG)
   - One short audio bed (MP3/WAV), or skip audio
4. Add the image to the timeline (~8–10 s). Optionally add a text overlay: `Easy Editing demo`.
5. Export → MP4 → Start export. **Keep the tab open.**
6. Verify:
   - Download plays in Chrome
   - Container duration ≈ timeline duration (e.g. parse MP4 with Quick Look / `ffprobe` if available)
   - Screenshot one mid-timeline frame showing the image and text

## Expected evidence to keep

| Artifact | Notes |
|----------|-------|
| `Sale-Demo.mp4` (or dialog download name) | MP4 from browser export |
| Frame screenshot | Mid composition |
| Notes | Wall-clock export time, browser, OS |

Fixtures under `tests/fixtures/` can seed media for automated journeys; they are not a substitute for a real UI export when selling.

## Desktop demo (when toolchain exists)

1. `pnpm desktop:dev` with FFmpeg on `PATH`
2. Same creative steps
3. Export MP4 or WebM; confirm `Exports/` under the native workspace
4. Silent video test: import a video with no audio track — export must succeed after `probe_has_audio_stream` (F-14)
