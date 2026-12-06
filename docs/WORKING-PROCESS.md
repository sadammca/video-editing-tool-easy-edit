# Easy Editing — Full Working Process

> **Version:** 0.2.0 (pre-release, NOT READY for production)  
> **Stack:** Next.js 16 + React 19 + TypeScript + Tailwind 4 + Tauri 2  
> **Model:** Local-first — no accounts, auth, cloud, collaboration, or uploads

This document describes how the product works end-to-end: user flow, architecture,
data flow, persistence, and how to develop/test it. Prefer this plus `docs/release/*`
over older README “Current limitations” notes (some are stale).

**Sale / buyer disclosure:** [SALE-READINESS.md](./SALE-READINESS.md) · demo recipe [demo/DEMO-PROJECT.md](./demo/DEMO-PROJECT.md) · licence [release/licence-decision.md](./release/licence-decision.md)

**Version-wise working steps:** [versions/README.md](./versions/README.md) · [v0.2.0](./versions/v0.2.0/WORKING-STEPS.md) · [v0.1.0](./versions/v0.1.0/WORKING-STEPS.md)

---

## 1. What this product is

**Easy Editing** is a local-first video editing workspace. One editor surface handles
media library, timeline editing, trimming, watermark/branding, text/shapes, audio,
animations/transitions, preview, and export.

| Runtime | Status |
|---------|--------|
| **Browser** | Usable for evaluation: OPFS/FSA workspace + ffmpeg.wasm export (MP4/MOV) |
| **Desktop (Tauri)** | Rust source exists under `src-tauri/`; **not compiled/tested** in this tree |

See: `docs/release/final-release-audit.md`, `docs/release/known-limitations.md`.

---

## 2. Repo map

| Path | Role |
|------|------|
| `src/app/` | Routes & layouts (static-export compatible) |
| `src/components/` | Editor, timeline, media, watermark, layout, UI primitives |
| `src/features/` | Projects, video-editor store, export, trimming, watermark, workspace |
| `src/lib/` | Composition, media, projects, export, platform adapters, preview |
| `src/types/` | Shared contracts |
| `src-tauri/` | Tauri 2 / Rust commands (export, files, projects, workspace) |
| `docs/` | Architecture, user guide, phases, release |
| `tests/unit/`, `tests/e2e/` | Vitest + Playwright |
| `scripts/` | `copy-ffmpeg-core.mjs`, `prune-desktop-assets.mjs` |
| `agents/`, `skills/` | Agent briefs for phases / release QA |

### `src/features/`

| Folder | Notes |
|--------|--------|
| `projects/` | Dashboard/grid, creation, provider, mapping |
| `video-editor/` | `editor-store.tsx`, `tools.ts`, shortcuts |
| `export/` | `export-workflow.ts` orchestrator |
| `trimming/` | Trim ops, trim-bar math |
| `watermark/` | Presets + batch (batch desktop-oriented; disabled in browser) |
| `workspace/` | Gate, selector, summary, settings overview |

### `src/lib/`

| Folder | Notes |
|--------|--------|
| `composition/` | Schema, eval, animation, timeline, watermark, validation |
| `export/` | `render-plan.ts`, `visual-layers.ts`, `browser-render-args.ts` |
| `media/` | Import, validation, fingerprint, relink, temp |
| `projects/` | Save, backup, recovery, migrate, relink, history |
| `platform/` | `browser/*`, `desktop/*`, `detect.ts` |
| `preview/`, `timeline/`, `workspace/`, `utilities/` | Fit size, playhead/ruler, layout paths |

---

## 3. Screens & routes

Routes use **query params**, not dynamic segments (required for Tauri static export).

| Route | Purpose |
|-------|---------|
| `/` | Redirect → `/dashboard` |
| `/dashboard` | Overview, workspace summary, recent projects |
| `/projects` | Project list + create |
| `/editor?project=<id>` | **Single editor surface** |
| `/settings` | Workspace, appearance, About |
| `/help` | Workflow, shortcuts, FAQ |

**App bootstrap** (`src/app/layout.tsx`):

`PlatformProvider` → `WorkspaceProvider` → `ProjectsProvider` → `ProjectCreationProvider`

**Platform factory:** `src/lib/platform/index.ts` → browser or desktop adapter.

---

## 4. Happy-path working process (user)

### Step 1 — Create a project

1. Open My Projects (`/projects`) → **New project**.
2. Set name, aspect ratio, resolution, FPS.
3. App opens `/editor?project=<id>`.

Docs: `docs/user-guide/create-first-project.md`, `docs/project-management/project-creation.md`

### Step 2 — Workspace

- **Browser default:** `browser://opfs/VideoStudio` (OPFS). Clearing site data wipes it.
- **Optional:** File System Access folder → `browser://fsa/<folder>`.
- Never label browser storage as a native desktop workspace.

Docs: `docs/media-engine/WORKSPACE.md`, `docs/project-management/project-storage-architecture.md`

### Step 3 — Import media

1. Left tool: **Media Library**.
2. Import validates extension / MIME / signature / size.
3. Files copy into workspace `Imports/{Images,Videos,Audio}/`.
4. Metadata + thumbnails are generated; **project JSON stores refs only** (never binary).

Key code: `src/lib/media/media-import-service.ts`  
Docs: `docs/user-guide/import-media.md`, `docs/media-engine/IMPORT-PIPELINE.md`

### Step 4 — Build the timeline

1. Add images / video / audio to tracks.
2. Optionally add text, shapes, logo, watermark, background.
3. Edit with left tools:

| Tool ID | Label | What it does |
|---------|-------|--------------|
| `media` | Media Library | Browse / add imported media |
| `image` | Image Editing | Transform + animate images |
| `trim` | Trim & Duration | Duration, split, section trim |
| `branding` | Logo & Branding | Logo overlay |
| `watermark` | Watermark | Image / logo / text watermarks |
| `text` | Text & Overlays | Titles, captions, shapes |
| `audio` | Audio Editing | Volume, fades, trim |
| `background` | Background | Canvas background / fit |
| `export` | Export | Validate + render |

Defined in `src/features/video-editor/tools.ts`.  
(`effects` / Animation & Transitions is commented out of the nav but still reachable via timeline / MotionInspector / image animation UI.)

### Step 5 — Preview

- `PreviewStage` evaluates the composition at the playhead.
- Play / pause, scrub, zoom; missing-media banners when files are gone.

Key code: `src/components/editor/preview-stage.tsx`, `src/lib/composition/evaluation.ts`  
Docs: `docs/preview-engine.md`

### Step 6 — Save / backup

- Autosave + Cmd/Ctrl+S.
- Backups and crash recovery from the editor toolbar.

Docs: `docs/project-management/project-save-and-autosave.md`, `project-backup-system.md`, `project-recovery-system.md`

### Step 7 — Export

1. Open **Export** tool / dialog.
2. Preflight: composition valid, media present, duration > 0, export settings OK.
3. Compile `buildRenderPlan` → run renderer:
   - **Browser:** ffmpeg.wasm → download Blob (MP4/MOV). WebM **disabled** (VP9 wasm crash).
   - **Desktop:** local FFmpeg via Rust (`src-tauri/src/commands/export.rs`) — **unverified**.
4. Best-effort copy into workspace `Exports/`.

Key code:

- `src/features/export/export-workflow.ts`
- `src/lib/export/render-plan.ts`
- `src/lib/platform/browser/browser-export-service.ts`

Docs: `docs/export-workflow.md`, `docs/user-guide/export-video.md`

---

## 5. Architecture (layers)

### 5.1 Composition — single source of truth

`ProjectComposition` drives **both** preview and export. CSS animations are never the source of truth.

| Concern | Path |
|---------|------|
| Types | `src/types/composition.ts` |
| Defaults / tracks | `src/lib/composition/defaults.ts` |
| Schema / migrate | `src/lib/composition/schema.ts` |
| Validate | `src/lib/composition/validation.ts` |
| Timeline ops | `src/lib/composition/timeline.ts` |
| Frame evaluation | `src/lib/composition/evaluation.ts` |
| Animation / motion / transitions | `animation.ts`, `motion.ts`, `transitions.ts` |
| Editor state | `src/features/video-editor/editor-store.tsx` |

Tracks include image, audio, text, shape, logo, watermark, and video (see `defaults.ts`).

### 5.2 Media engine

Import → validate → fingerprint → metadata → thumbnails → library refs → relink / temp cleanup.

Orchestration: `src/lib/media/*`  
Browser adapters: `src/lib/platform/browser/browser-media-*.ts`  
Docs: `docs/media-engine/*`

### 5.3 Preview

`evaluateComposition(composition, playheadMs)` → `EvaluatedFrame` → `PreviewStage`.

### 5.4 Export / render

```
validateComposition
  → check media availability
  → buildRenderPlan(composition, mediaRefs, outputPath)
  → RenderPlan { inputs, filterComplex, ffmpegArgs, … }
  → BrowserExportService (ffmpeg.wasm) | Desktop export.rs (FFmpeg)
```

User text for `drawtext` must go through `escapeDrawtext` + `expansion=none`.

### 5.5 Project management

CRUD, save/autosave, backup, recovery, migration, relinking, export history.

Services: `src/lib/projects/*`  
UI: `src/features/projects/*`  
Docs: `docs/project-management/*`

### 5.6 Platform split

| | Browser | Desktop |
|--|---------|---------|
| Workspace | OPFS / FSA | Native folder (Tauri) |
| Export | ffmpeg.wasm | System FFmpeg via Rust |
| Status | Working for eval | Unverified |

---

## 6. Data flow diagram

```
ProjectConfig (Projects/<id>/project.json)
  └── composition: ProjectComposition
        settings | background | tracks[] | exportSettings
        + media references (paths/metadata only)

Editor edits (editor-store / timeline / inspectors)
        │
        ├─► PreviewStage
        │     evaluateComposition(composition, playheadMs)
        │     → EvaluatedFrame (layers, audio, transitions, watermarks)
        │
        └─► Export
              buildRenderPlan → FFmpeg filter graph
              → download / Exports/
```

**Invariant:** Preview (`PreviewStage`) and FFmpeg export (`buildRenderPlan`) share the same composition model (`src/lib/composition/evaluation.ts` and `animation.ts`).

---

## 7. Persistence layout

```
<WorkspaceRoot>/
  Projects/<projectId>/
    project.json          # config + composition + media refs
    metadata.json
    thumbnail.jpg
    backups/, recovery/, cache/, exports/, logs/
  Imports/{Images,Videos,Audio}/
  Exports/
  Temporary/
  Workspace-Settings/     # recent projects, watermark presets, …
```

| Runtime | Root | Notes |
|---------|------|--------|
| Browser OPFS | `browser://opfs/VideoStudio` | Default; clearing site data wipes it |
| Browser FSA | `browser://fsa/<folder>` | User-chosen folder |
| Desktop | Native folder via Tauri | Commands present; **not built/tested** |

Rules:

- Never store binary media in JSON.
- Never delete original user media when removing a project reference.
- Temp cleanup only via tracked temp manifest.
- Unknown metadata → `null` → UI shows **"Not available"**.

---

## 8. Feature side-paths

| Feature | Working process summary | Primary docs |
|---------|-------------------------|--------------|
| **Trim** | Set in/out, split, remove/keep sections, speed; export uses trimmed ranges | `docs/video-trimming-architecture.md`, `docs/user-guide/video-trimming.md` |
| **Watermark** | Position, opacity, blend; presets; batch is desktop-oriented / disabled in browser | `docs/watermark-architecture.md` |
| **Text / shapes** | Overlay clips on text/shape tracks; export via drawtext / drawbox / geq | `docs/text-overlays.md` |
| **Animation / transitions** | Motion channels + transition clips; evaluated for preview and render plan | `docs/image-animation-engine.md`, `docs/scene-transitions.md` |
| **Audio** | Volume, fades, trim; sync with composition time | `docs/audio-editing.md` |
| **Missing media** | Detect on load/export → relink dialog | `docs/user-guide/missing-media-relinking.md` |
| **Backup / recovery** | Periodic backups; crash recovery workflow | `docs/user-guide/backup-and-recovery.md` |

---

## 9. Dev / build / test commands

```bash
pnpm install          # + copies ffmpeg cores (postinstall)
pnpm dev              # http://localhost:3000
pnpm typecheck
pnpm lint
pnpm test             # Vitest
pnpm test:e2e         # Playwright (once: pnpm exec playwright install chromium)
pnpm build            # Web production
pnpm build:desktop    # Static export for Tauri (+ prune wasm)
pnpm desktop:dev      # Needs Rust + FFmpeg on PATH
pnpm rust:check / rust:test
```

**Gate before calling work complete:** typecheck, lint, test, test:e2e, build.

---

## 10. Constraints (must keep)

1. Local-first only — no cloud/auth/uploads.
2. Do not fake export, rendering, media processing, or persistence; disable + label unimplemented features.
3. One editor surface — no separate trim/watermark apps.
4. Preview and export share `ProjectComposition` + evaluation/animation logic.
5. Static-export-safe routes (query params).
6. UI tokens from `src/app/globals.css` and primitives from `src/components/ui`.
7. Browser workspaces labelled browser storage/folder, never native.

---

## 11. Phase / release status

| Phase | Focus |
|-------|--------|
| 03–04 | App shell, media engine, workspace |
| 05 | Image-to-video, composition, preview, render plan |
| 06 | Watermark |
| 07 | Video trimming |
| 08 | Project management / storage |
| 09 | Performance baselines — **missing** |
| 10 | Final QA / security / release prep |
| 11 | Multi-track timeline (v0.2.0) — video/audio tracks, reorder, ripple |

**Verdict:** NOT READY. Browser path is the supported evaluation path. Open blockers include unverified desktop, security issues on filesystem/FFmpeg args (S-1/S-2), licensing, and no installers.

Version is single-sourced in four files and enforced by `tests/unit/version-consistency.test.ts` (see `VERSION.md`).

---

## 12. Documentation index

### User guide

`docs/user-guide/README.md` and linked guides (import, timeline, trim, export, etc.)

### Architecture

- Composition: `docs/composition-model.md`
- Preview: `docs/preview-engine.md`
- Render: `docs/rendering-engine.md`
- Export: `docs/export-workflow.md`
- Media: `docs/media-engine/*`
- Projects: `docs/project-management/*`
- Design: `docs/design-system/*`

### Release

`docs/release/{final-release-audit,known-limitations,security-audit,build-and-installation,platform-support}.md`  
`VERSION.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`

### Note on stale docs

Some older files still say preview is a placeholder or export/trimming are disabled. Trust **code + Phase 05–10 / release docs** when they conflict with early README / media-architecture “Export: Disabled” claims.
