# Phase 03 — UI Foundation & Design System

## Delivered

- Token-driven dark design system in `src/app/globals.css` with the exact
  palette, layout, radius, elevation, motion and z-index scales.
- Full primitive set: button, card, badge, input, textarea, label, dialog,
  select, slider, switch, tabs, dropdown menu, tooltip, separator, scroll area.
- Application shell: collapsible sidebar, topbar with workspace summary and
  preview badge, page header, dashboard, projects, settings, help, 404, error
  and loading states.
- Project creation dialog with name/aspect/resolution/FPS validation and
  computed canvas dimensions; session-only project store.
- Single editor surface with eight tools, per-tool inspector, preview stage,
  playback controls, four-track timeline, ruler/playhead, track visibility and
  lock, clip selection and timeline zoom.
- Workspace gate and selector; browser preview workspace is explicitly labelled
  and never presented as a native workspace.
- Vitest and Playwright coverage for formatting, validation, editor state,
  timeline interaction and core navigation.

## Notable decisions

- Static-export friendly routes: `/editor?project=<id>` replaces dynamic
  `/editor/[projectId]`. The old dynamic demo routes were removed.
- Next.js 16, React 19, Tailwind 4 (CSS-first `@theme`), TypeScript 6 and
  pnpm 12 are the installed versions; the UI targets those, not older plans.
- Project persistence, media import, rendering and export remain explicitly
  unimplemented and disabled.

## Verification

| Command | Result |
| --- | --- |
| `pnpm typecheck` | Pass |
| `pnpm lint` | Pass (0 errors) |
| `pnpm test` | Pass (4 files, 21 tests) |
| `pnpm test:e2e` | Pass (4 tests, Chromium) |
| `pnpm build` | Pass (7 static routes) |
| `pnpm build:desktop` | Pass (static export in `out/`) |

`pnpm format:check` currently reports pre-existing formatting drift across 65
files; it is not one of the phase gates. Rust checks were not run — no Rust
toolchain is installed in this environment. No Tauri Rust source exists yet.

## Known limitations

- Projects and preferences reset on reload; no persistence layer is wired.
- The preview is a placeholder canvas; playback only advances the playhead.
- Media, watermark/branding image selection, effects processing and export are
  not implemented.
- The browser build cannot select native folders.
- jsdom 30 declares Node `^22.22 || ^24.15 || >=26`; unit tests pass on the
  local Node 25.4.0 but the engine mismatch should be resolved by pinning Node.
