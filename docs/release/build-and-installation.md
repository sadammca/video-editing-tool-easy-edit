# Build and Installation — Easy Editing 0.1.0

Only the commands marked **Executed** were run during Phase 10 (macOS 15.x arm64, Node v24.23.0, pnpm 12.26.0). Everything else is documented intent and is marked **Not executed**.

## 1. Prerequisites

| Need | Version | Notes |
|------|---------|-------|
| Node.js | `.nvmrc` pins 22 LTS; Phase 10 used v24.23.0 | Both work for the web build and unit tests |
| pnpm | 12.26.0 (`packageManager`) | Use the existing `pnpm-lock.yaml`; do not upgrade dependencies as part of a release |
| Chrome / Chromium | any current | Playwright uses system Chrome (`channel: "chrome"`) and bundled Chromium (`pnpm exec playwright install chromium` once) |
| Rust stable + Tauri 2 prerequisites | stable (sale readiness used 1.100.x) | Required for `pnpm rust:*` / `desktop:*` |
| FFmpeg on `PATH` | **4.4+** with **libx264** (libvpx-vp9 optional for WebM) | Desktop export only; **not bundled**. macOS: `brew install ffmpeg`. The app refuses export when the binary is missing, older than 4.4, or lacks libx264. |

## 2. Clean install and web build

```bash
pnpm install        # runs postinstall: copies @ffmpeg/core + lib into public/ffmpeg/
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm build          # web build (Next.js)
```

`postinstall` and the `build` / `build:web` scripts run `scripts/copy-ffmpeg-core.mjs` so browser export works after a fresh clone and on Vercel (where an install-cache hit can skip lifecycle scripts). Without `public/ffmpeg/ffmpeg-core.{js,wasm}` and `public/ffmpeg/lib/`, export fails with HTTP 404. The copy step exits non-zero if `@ffmpeg/core` or `@ffmpeg/ffmpeg` is missing.

Run the web build locally: `pnpm start` (after `pnpm build`) or `pnpm dev` for development. Serve over `http://localhost` or HTTPS: OPFS and WebAssembly instantiation require a secure context. No special response headers (COOP/COEP) are needed: the single-thread ffmpeg core is used.

Deploying the web build is a hosting decision outside this repository; if deployed, see privacy notes about server logs.

## 3. Desktop build (Tauri 2)

```bash
pnpm build:desktop      # BUILD_TARGET=desktop next build (static export to out/) then removes out/ffmpeg
pnpm rust:check
pnpm rust:test
pnpm desktop:dev
pnpm desktop:build      # tauri build
```

- `pnpm build:desktop` is executable without Rust; `out/` excludes the 32 MB ffmpeg.wasm.
- **Sale readiness (2026-12-06):** Rust toolchain installed; `cargo generate-lockfile` produced `src-tauri/Cargo.lock`; `pnpm rust:check` and `pnpm rust:test` (13 tests) passed. FFmpeg 9.1 on PATH with libx264. See `docs/SALE-READINESS.md` for installer build evidence.
- **Bundling** (`bundle.active: true`) with icons under `src-tauri/icons/`. FFmpeg remains a **PATH prerequisite** (version check in `export_capabilities`); sidecar bundling is deferred. Code signing/notarisation is still an owner step for public distribution.

## 4. Version and release naming

The single version is **0.1.0** (see `VERSION.md`). It must match in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` and `src/config/app.ts`; `tests/unit/version-consistency.test.ts` enforces this. Use semantic versioning; release candidates use a `-rc.N` suffix (for example `0.1.0-rc.1`) applied to all four files together.

### Tagging a release (after changes are committed)

```bash
# Ensure working tree is clean and version files match 0.1.0
git tag -a v0.1.0 -m "Easy Editing 0.1.0 sale-readiness pre-release"
git push origin v0.1.0   # only when intentionally publishing the tag
```

Do not tag until licence `[COPYRIGHT_HOLDER]` is filled if the tag is meant for commercial distribution.

## 5. Clean-install verification

| Step | Result |
|------|--------|
| Fresh `pnpm install` from the lockfile in an empty directory | **Not executed** (a fresh checkout was not created; the existing working tree was used) |
| `postinstall` script run on the existing tree and copies exist in `public/ffmpeg/` | Executed (files present; export works) |
| First launch in a clean browser profile (no workspace) | Executed implicitly by the Playwright e2e runs, which start from a fresh browser context each time |
| Clean-machine desktop install | **Not executed** (no installer exists) |

## 6. Update strategy

Easy Editing has **no automatic updater and no cloud component**, by design.

- **Web build:** users get a new version when they load the newly deployed build. Project files are versioned JSON; `ProjectMigrationService` migrates older `project.json` files on open, and the pre-restore snapshot/backups protect existing projects. Browser-stored projects survive a redeploy because OPFS belongs to the origin, not the build.
- **Desktop build (when it exists):** manual download and reinstall. Project folders are outside the app bundle and are untouched by reinstalling. Do not enable the Tauri updater plugin: it contacts a remote server and is outside the local-first constraint.
- **Before any upgrade:** use "Project backups" (editor toolbar) or copy the workspace folder.
- **Rollback:** reinstall the previous build. Projects saved by a newer schema may not open in an older build; keep a backup before upgrading.
