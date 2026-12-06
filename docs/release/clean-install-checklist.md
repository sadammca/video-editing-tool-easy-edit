# Clean-install checklist — Easy Editing 0.1.0

Run this on a machine that will ship or demo the product. Mark each row after you execute it.

| Step | Command / action | Status |
|------|------------------|--------|
| 1 | Fresh clone or clean worktree | |
| 2 | `pnpm install` (confirm `public/ffmpeg/` cores exist) | |
| 3 | `pnpm typecheck && pnpm lint && pnpm test` | |
| 4 | `pnpm exec playwright install chromium` then `pnpm test:e2e` | |
| 5 | `pnpm build` then open `pnpm start` — create project, export MP4 | |
| 6 | Confirm favicon loads (`/favicon.svg`) | |
| 7 | Install Rust stable + Tauri prerequisites | |
| 8 | `cargo generate-lockfile` in `src-tauri/` and commit `Cargo.lock` | |
| 9 | `pnpm rust:check && pnpm rust:test` | |
| 10 | `pnpm desktop:build` — confirm installer/app bundle exists | |
| 11 | Clean-machine install of that bundle; export with FFmpeg on PATH | |
| 12 | Tag `v0.1.0` only after owner licence decision | |

Web path (steps 1–6) is the supported evaluation path today. Desktop steps 7–11 remain **required** before claiming a shippable desktop product.
