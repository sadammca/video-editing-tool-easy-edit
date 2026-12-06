# Easy Editing v0.1.0 — Working steps

**Status:** Pre-release (source / browser evaluation). Not a production warranty.  
**Theme:** Local-first editor with one surface, project management, and browser export.

## What this version includes

- Projects, autosave, backups, recovery (browser OPFS / FSA)
- Media import (validated), library, thumbnails
- Single track per kind (image, video, audio, text, shape, logo, watermark)
- Trim, text/shapes, watermark, logo, audio, animations/transitions
- Preview from `ProjectComposition`
- Export MP4 / MOV in browser (ffmpeg.wasm); WebM disabled in browser
- Desktop Tauri shell + PATH FFmpeg (sale-readiness verified on macOS arm64)

## Run the app

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

Optional desktop (needs Rust + FFmpeg on `PATH`):

```bash
pnpm desktop:dev
```

## Working steps (happy path)

### 1. Create a project

1. Open **My Projects** (`/projects`).
2. Click **New project**.
3. Set name, aspect ratio, resolution, FPS.
4. Editor opens at `/editor?project=<id>`.

### 2. Workspace

- Default browser storage: `browser://opfs/VideoStudio`.
- Optional: choose a File System Access folder.
- Clearing site data can wipe OPFS projects — use backups or a folder for important work.

### 3. Import media

1. Left tools → **Media Library**.
2. Import images / video / audio (validated copy into `Imports/`).
3. Select items → **Add to timeline**.

### 4. Edit on the timeline

1. Use tools: Image, Trim, Logo, Watermark, Text, Audio, Background.
2. Scrub playhead; Play / Pause in the preview.
3. Adjust properties in the right inspector.
4. Undo / Redo from the toolbar (Cmd/Ctrl+Z).

### 5. Save and backup

1. Autosave runs while you edit; or **Cmd/Ctrl+S**.
2. **Project backups** from the toolbar for checkpoints / recovery.

### 6. Export

1. Click **Export**.
2. Choose MP4 or MOV (WebM not available in browser).
3. Start export → download when ready (also best-effort save under `Exports/`).
4. Keep the tab open until export finishes.

## Limits in v0.1.0

- One video track and one audio track (no extra tracks yet — that is v0.2.0).
- Browser WebM export disabled.
- Batch watermark is desktop-oriented.
- See `docs/release/known-limitations.md` and `docs/SALE-READINESS.md`.

## Docs for this era

- `docs/WORKING-PROCESS.md`
- `docs/user-guide/`
- `docs/SALE-READINESS.md`
- `docs/export-workflow.md`
- Phases 03–10 under `docs/phases/` and completion reports
