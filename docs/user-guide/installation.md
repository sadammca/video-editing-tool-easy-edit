# Installation

## Browser (available now)

Easy Editing runs in a web browser from a deployed or locally started build. It has been tested only on **Google Chrome on macOS (Apple Silicon)**. Other browsers and operating systems are untested.

Requirements: a recent Chromium-based browser with WebAssembly and OPFS support, and enough memory for in-browser rendering (see [export-video.md](export-video.md)).

To run it yourself from the source code:

```bash
pnpm install
pnpm dev
```

Then open http://localhost:3000. Developer details are in `docs/release/build-and-installation.md`.

## Desktop app (not available yet)

A Tauri desktop shell exists in the source code but has not been built or tested, and there is no installer. Do not rely on it. When it exists it will need FFmpeg installed on your computer.

## Updating

There is no automatic update. Back up your projects first (see [backup-and-recovery.md](backup-and-recovery.md)), then use the new build. Older project files are migrated when opened.
