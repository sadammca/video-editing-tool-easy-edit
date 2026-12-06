# Release Notes — Easy Editing 0.1.0 (pre-release)

> **Status: not ready for production.** This build is suitable for evaluation in the browser. The desktop application has not been compiled or tested. See `docs/release/final-release-audit.md`.

## What it is

A local-first video editor. No accounts, no cloud, no uploads. Projects and media stay on your device (browser storage, or a folder you choose, in the browser build).

## What you can do

- Create projects with a chosen aspect ratio, resolution and frame rate.
- Import images, video and audio (JPG, PNG, WebP, GIF, BMP; MP4, MOV, WebM, MKV, AVI, M4V; MP3, WAV, AAC, M4A, OGG, FLAC) with validation by extension, type, file signature and size.
- Arrange image, video and audio clips on a timeline; trim, split and set durations.
- Animate images (Ken Burns, pan, fade, slide, scale, custom pan/zoom) and add scene transitions (fade, crossfade, slide, zoom).
- Add text and shape overlays, a logo, and image/logo/text watermarks.
- Edit audio volume, fades and trimming; set the canvas background and fit.
- Save automatically, create backups, recover after a crash, and relink missing media.
- Export MP4 or MOV. In the browser the file renders in the tab (ffmpeg.wasm) and downloads.

## Verified in this release

- MP4 1080p and 720p and MOV 720p browser exports of a 40 s image + text + audio project: correct duration (video 40.000 s, audio 40.023 s), plays in Chrome, decodes with macOS Quick Look and CoreAudio.
- Typecheck, lint (0 errors), 104 unit tests and 11 Playwright e2e tests on Chrome/Chromium (see the audit for exact numbers).
- Accessibility script across all routes: no unnamed controls or unlabeled inputs after fixes.

## Fixed since the last internal build

- Exports were silently truncated to the first scene's length in the video track.
- Text containing an apostrophe, `%` or a line break exported incorrectly or not at all.
- Misleading text on the Help, Settings and README pages.
- Slider and landmark accessibility problems in the editor.

## Known limitations (summary)

- **WebM export is not available in the browser** (the VP9 encoder in ffmpeg.wasm crashes). MP4 and MOV work.
- Browser export runs on one thread; long or 4K projects are slow or may run out of memory. Keep the tab open.
- Desktop: not built or tested. It needs FFmpeg installed and has unresolved security hardening (unscoped file and FFmpeg-argument commands).
- No installers, no application icon, no licence or copyright holder chosen yet; the browser build includes a GPL-licensed ffmpeg.wasm core that needs a licence decision.
- Settings defaults (resolution, frame rate, reduce motion) are not saved.
- Only tested on Chrome (macOS, Apple Silicon). Safari, Firefox, Windows and Linux are untested.

Full list: `docs/release/known-limitations.md`. Platform status: `docs/release/platform-support.md`.

## Upgrading

No automatic updates. Back up your workspace (Project backups, or copy the folder) before replacing a build. Older project files are migrated on open.
