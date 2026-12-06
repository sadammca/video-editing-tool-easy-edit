# Easy Editing

Local-first video editing workspace built with Next.js App Router and Tauri 2.
Media library, trimming, watermark, branding, text, audio and effects live in a
single editor — no separate watermark or trim apps.

Everything runs on your device (no accounts, no uploads). Features: persisted
browser or desktop workspaces, validated media import with metadata and
thumbnails, an image/video/audio timeline with trimming, animation and
transitions, text/shape overlays, watermark and logo branding, project
management with backups and recovery, and export to MP4, WebM and MOV.

Export renders in the browser with ffmpeg.wasm (download) or, in the Tauri
desktop shell, with a local FFmpeg executable. **Version 0.1.0 is a
pre-release.** The desktop shell has not been compiled or tested; see
`docs/release/final-release-audit.md`, `docs/release/known-limitations.md` and
`docs/release/platform-support.md` before relying on it.

## Stack

- Next.js 16 (App Router, Turbopack) and React 19
- TypeScript 6, Tailwind CSS 4 (CSS-first `@theme` tokens)
- Radix UI primitives, lucide icons
- Tauri 2 desktop shell (Rust source in `src-tauri/`, not yet built or tested)
- Vitest + Testing Library, Playwright
- pnpm 12

## Requirements

- Node.js: CI target is Node 22 LTS (`.nvmrc`). Unit tests pass on Node 25 but
  jsdom 30 officially supports `^22.22 || ^24.15 || >=26`.
- pnpm 12 (`packageManager` pins the version).
- Rust stable + Cargo only if you want to run the desktop shell.

## Getting started

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. The browser build creates a persistent workspace in
managed browser storage (OPFS), or can use a File System Access folder when the
browser supports it. Browser imports are copied into that workspace; nothing is
uploaded. The desktop shell needs a Rust toolchain and FFmpeg on `PATH`.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start Next.js development server |
| `pnpm build` | Production web build |
| `pnpm build:desktop` | Static export for Tauri |
| `pnpm typecheck` | TypeScript check |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest |
| `pnpm test:e2e` | Playwright (install Chromium once) |
| `pnpm format` / `pnpm format:check` | Prettier |
| `pnpm desktop:dev` / `desktop:build` | Tauri (requires Rust) |

## Routes

- `/` → redirects to `/dashboard`
- `/dashboard` — overview, workspace summary, recent projects
- `/projects` — project list and creation
- `/editor?project=<id>` — single editor surface
- `/settings` — workspace, appearance, defaults, app info
- `/help` — workflow, shortcuts, FAQ, troubleshooting

Dynamic route segments are intentionally avoided so the same codebase can be
statically exported for Tauri.

## Structure

```
src/app/            routes and layouts
src/components/ui/  reusable primitives
src/components/     layout, editor and timeline components
src/features/       projects, workspace, video-editor state
src/lib/            platform adapters, utilities
src/types/          shared contracts
tests/unit/         Vitest tests
tests/e2e/          Playwright tests
docs/               design system, testing, phase reports
```

## Current limitations

- Browser projects and media persist only in browser storage or a selected folder.
- The editor preview stage is still a placeholder; media preview is available in
  the media library.
- Frame rate, codec and audio channel metadata are unavailable in browsers and are
  labelled "Not available".
- Trimming, compositing, overlays, effects, rendering and export are disabled.
- Tauri Rust source/capabilities are not implemented; desktop media calls fail
  explicitly. FFmpeg/FFprobe are not installed.
- Preferences and reduce-motion are session-only.

## Documentation

- `docs/WORKING-PROCESS.md` — end-to-end working process
- `docs/versions/` — version-wise working steps (`v0.1.0`, `v0.2.0`)
- `docs/SALE-READINESS.md` — buyer disclosure / sale readiness one-pager
- `NEXTJS-ARCHITECTURE.md`, `APP-ROUTER-STRUCTURE.md`, `TAURI-INTEGRATION.md`
- `MEDIA-ENGINE-ARCHITECTURE.md`, `STORAGE-ARCHITECTURE.md`,
  `TECHNOLOGY-DECISIONS.md`
- `docs/design-system/DESIGN-SYSTEM.md`, `COMPONENT-CATALOG.md`,
  `EDITOR-LAYOUT.md`
- `docs/testing/TESTING.md`, `docs/testing/MEDIA-TESTING.md`
- `docs/media-engine/*` — architecture, workspace, import, validation, metadata,
  thumbnails, library, preview, references, relinking, temp files, security and
  performance
- `docs/phases/PHASE-03.md`, `docs/phases/PHASE-04.md`
