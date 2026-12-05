<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project commands

Run these before reporting work complete:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

Playwright needs Chromium once: `pnpm exec playwright install chromium`.
Rust/Tauri commands (`pnpm rust:check`, `pnpm rust:test`, `pnpm desktop:dev`)
require a Rust toolchain that is not installed here.

## Constraints

- Local-first only: no accounts, auth, cloud storage, collaboration or uploads.
- Do not fake export, rendering, media processing or persistence. Disable and
  label unimplemented features.
- Browser workspaces use OPFS by default (`browser://opfs/VideoStudio`) or an
  optional File System Access folder. They are labelled browser storage/folder,
  never native.
- Persist projects as `Projects/<id>/project.json`; store media metadata only,
  never binary content. Use `src/lib/media/media-import-service.ts` and validate
  extension/MIME/signature/size before writing.
- Never delete original user media when removing a project reference. Temporary
  cleanup must use the temp manifest and remove only tracked files.
- Unknown metadata fields stay `null` and render as "Not available". Desktop media
  calls fail explicitly unless a compiled Tauri Rust backend and FFmpeg binary
  are present (`src-tauri/src/commands/export.rs` provides the Phase 05 FFmpeg
  export backend; `rust:check`/`rust:test` require a Rust toolchain).
- Keep one editor surface; no separate trim/watermark applications.
- Keep preview (`PreviewStage`) and FFmpeg export (`buildRenderPlan`) driven by
  the single `ProjectComposition` model (`src/lib/composition/evaluation.ts`
  and `animation.ts`); never use CSS animations as source of truth.
- Routes must stay static-export compatible (query params, not dynamic
  segments) for the Tauri build.
- UI must use tokens from `src/app/globals.css` and primitives from
  `src/components/ui`; never hardcode palette hex values.
- Browser builds use `browser://opfs/VideoStudio` or `browser://fsa/<folder>`;
  never present them as native desktop workspaces.

## Key docs

- `docs/design-system/DESIGN-SYSTEM.md`
- `docs/design-system/COMPONENT-CATALOG.md`
- `docs/design-system/EDITOR-LAYOUT.md`
- `docs/testing/TESTING.md`
- `docs/testing/MEDIA-TESTING.md`
- `docs/media-engine/ARCHITECTURE.md`
- `docs/media-engine/WORKSPACE.md`
- `docs/image-to-video-architecture.md`
- `docs/composition-model.md`
- `docs/rendering-engine.md`
- `docs/export-workflow.md`
- `docs/phase-05-testing.md`
- `docs/phase-05-completion-report.md`
- `docs/watermark-architecture.md`
- `docs/watermark-rendering.md`
- `docs/watermark-testing.md`
- `docs/phase-06-completion-report.md`
- `docs/video-trimming-architecture.md`
- `docs/trimming-export-integration.md`
- `docs/trimming-testing.md`
- `docs/phase-07-completion-report.md`
- `docs/project-management/project-management-overview.md`
- `docs/project-management/project-storage-architecture.md`
- `docs/project-management/project-testing.md`
- `docs/project-management/phase-08-completion-report.md`
- `docs/phases/PHASE-03.md`
- `docs/phases/PHASE-04.md`
- `agents/video-studio-phase05.md`
- `agents/video-studio-phase06.md`
- `agents/video-studio-phase07.md`
- `agents/project-management-agent.md`
- `agents/project-storage-agent.md`
- `agents/backup-recovery-agent.md`
- `agents/project-testing-agent.md`

## Release, QA and security (Phase 10)

- Status of 0.1.0: **pre-release, NOT READY for production**. Read
  `docs/release/final-release-audit.md` and `docs/release/known-limitations.md` before
  describing what works.
- Browser export renders with ffmpeg.wasm from the same `buildRenderPlan`
  (`src/lib/platform/browser/browser-export-service.ts`). MP4 and MOV only: the VP9
  encoder in the wasm core crashes, so WebM is disabled in the browser. Keep user text
  going through `escapeDrawtext` + `expansion=none`.
- Client config must use static `process.env.NEXT_PUBLIC_*` references
  (`src/config/env.ts`); dynamic `process.env[key]` is not inlined in browser bundles.
- The version is single-sourced in four files and enforced by
  `tests/unit/version-consistency.test.ts` (see `VERSION.md`).
- Tauri capabilities do not protect custom commands: every command validates its own
  inputs. Unscoped filesystem commands and webview-controlled FFmpeg arguments are open
  blockers (`docs/release/security-audit.md` S-1, S-2). Rust that was not compiled is
  "unverified".
- Never claim a platform, installer or command result without having built, tested or
  run it. Do not invent copyright holders or licences. No auto-updater, no cloud.
- Do not add temporary probe specs to `tests/e2e`; exclude with `--grep-invert` and
  delete them before release.
- Verify exports by parsing per-track durations, playing the file and looking at a
  frame; a file existing proves nothing.

Release docs: `docs/release/{final-release-audit,acceptance-checklist,security-audit,privacy-and-data-handling,third-party-licenses,release-checklist,known-limitations,platform-support,build-and-installation}.md`,
`docs/user-guide/`, `VERSION.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`.

Agents: `agents/{release-manager,qa-engineer,security-audit-agent,packaging-agent,regression-testing-agent}.md`.
Skills: `skills/{final-qa,desktop-security-audit,production-packaging,release-management,end-to-end-acceptance-testing}/SKILL.md`.

