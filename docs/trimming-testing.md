# Trimming Testing

## Automated Suites

- **Unit Tests** (`tests/unit/trimming.test.ts`):
  - Frame/millisecond conversions, `parseTimecodeInput`, `timelineToSourceMs`/`sourceToTimelineMs` across playback speeds
  - `trimVideoStart` (with & without `anchorEnd`), `trimVideoEnd`, `resetVideoTrim`, `setVideoPlaybackSpeed`
  - `splitVideoClip` (valid split, edge/outside rejection, preserved `mediaId`)
  - `removeVideoSection` (start, end, middle split-and-join, full-clip rejection) & `keepVideoSection`
  - `evaluateComposition` (`video` layer `sourceTimeMs` & `audioGain`), `validateComposition` (`invalid-trim-range`), `buildRenderPlan` (`trim=`, `atempo=`, `drawtext=`), JSON persistence round-trip
- **UI Integration Tests** (`tests/unit/trimming-ui.test.tsx`, `tests/unit/editor-store.test.tsx`):
  - `VideoTrimInspector` exact timecode input, `±1` frame stepping, mute toggle, segment preview (`PLAY_SEGMENT` stopping at out-point)
- **Trim bar unit tests** (`tests/unit/trim-bar-math.test.ts`): pixel↔ms mapping, percent conversion, clamp/snap, and sliding a kept range.
- **Shortcut guards** (`tests/unit/editor-shortcuts.test.ts`): `isEditingTarget` / `isDialogOpen` so Delete/Backspace never fire inside fields or dialogs.
- **End-to-End Tests** (`tests/e2e/app.spec.ts`):
  - Imports real 3-second VP9 WebM fixture (`tests/fixtures/sample.webm`), adds to timeline, trims start to `00:00.500`, verifies `00:02.500` duration, saves & reloads project, and verifies restored trim state.
  - Visual trim bar: drag the end handle and assert `aria-valuenow` decreases; add text, press Delete/Backspace to remove it, Undo restores it.

## Native Runtime Limitation

`pnpm rust:check`, `pnpm rust:test` (including `validates_trimmed_video_ffmpeg_args`), and live FFmpeg binary export (`mp4`/`mov`/`webm`) require Rust and FFmpeg toolchains not installed in this environment.
