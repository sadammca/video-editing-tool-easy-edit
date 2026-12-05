# Phase 04 — Media Engine & Local File Management

## Scope delivered

- Browser workspace persisted in OPFS, with optional File System Access folder.
- Canonical PascalCase workspace layout and initialization/inspection.
- Persisted project JSON under `Projects/<id>/project.json`; project list hydrates
  from the workspace instead of session memory.
- Local media import for images, video and audio:
  - extension/MIME/signature/size validation;
  - duplicate fingerprinting;
  - browser metadata probing with honest unavailable fields;
  - temporary-manifest staging and cleanup;
  - managed copy into `Imports/<kind>/`;
  - JPEG thumbnail generation and workspace caching.
- Media library inside the single editor surface:
  - import, search, categories, sort, grid/list;
  - multi-select, remove reference, preview, relink, disabled reveal;
  - metadata details and availability badges.
- Missing-media detection and relink with stable media IDs.
- Settings temporary-file cleanup limited to manifest-tracked files.
- Shared source-of-truth types updated across browser and desktop adapters.

## Key files

- `src/types/media.ts`, `files.ts`, `workspace.ts`, `project.ts`
- `src/config/app.ts`
- `src/lib/platform/browser/browser-runtime.ts`
- `browser-workspace-service.ts`, `browser-file-service.ts`,
  `browser-project-store.ts`, `browser-media-service.ts`
- `browser-media-probe.ts`, `browser-thumbnail.ts`
- `src/lib/workspace/workspace-layout.ts`
- `src/lib/media/media-validation-service.ts`, `media-import-service.ts`,
  `media-fingerprint.ts`, `media-relink-service.ts`, `temp-file-service.ts`
- `src/features/projects/projects-provider.tsx`, `project-mapping.ts`
- `src/components/media/*`
- `tests/unit/*`, `tests/e2e/app.spec.ts`, `tests/fixtures/*`

## Verification

Commands run:

```bash
pnpm typecheck   # pass
pnpm lint        # pass
pnpm test        # 36 tests pass
pnpm test:e2e    # 6 tests pass
pnpm build       # pass
```

Rust commands were **not run**: `cargo`, `rustc` and `rustup` are not installed.

## Desktop / native limitations

`src-tauri` still has no Rust backend. The desktop adapter now has the extended
frontend media/file contracts, but native pick/probe/thumbnail/workspace/project
commands return explicit unavailable responses. No desktop success is simulated.

FFmpeg/FFprobe are not installed, so native codec/frame-rate metadata and native
thumbnails remain unavailable.

## Honest gaps

- Browser frame rate, codecs, sample rate and audio channels are shown as
  "Not available"; they are not guessed.
- Browser imports are workspace copies, not persistent links to original paths.
- Export, trimming, compositing, overlays and native reveal remain disabled.
- Temporary cleanup removes only tracked temp files, not orphaned media/thumbnails.
- File System Access picking cannot be automated in Playwright; OPFS is tested.

## Next phase gate

Stop here for review. Do not start Phase 05 until the user approves.
