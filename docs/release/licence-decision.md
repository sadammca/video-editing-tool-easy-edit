# Licence decision — Easy Editing sale readiness

**Status:** Owner action still required for the legal name of the copyright holder.  
**Recorded for sale readiness:** 2026-12-06.  
**Sale-readiness implementation (2026-12-06):** `[COPYRIGHT_HOLDER]` left as a deliberate placeholder. Commercial positioning is limited to **source/asset sale and browser evaluation** until the owner names the legal entity in `LICENSE` and the About screen.

This file records the **product licensing strategy** used for sale readiness. It does **not** invent a named copyright holder. Replace `[COPYRIGHT_HOLDER]` in `LICENSE` and the About screen when the owner confirms the entity name.

## 1. Application licence (chosen strategy)

| Item | Decision |
|------|----------|
| Application source & binaries (excluding third-party cores) | **Proprietary — All Rights Reserved** |
| Evaluation | Browser pre-release may be used for local evaluation |
| Redistribution / commercial resale of binaries | Not licensed until `LICENSE` names `[COPYRIGHT_HOLDER]` and a signed commercial agreement exists |
| Source-code sale | Allowed only under a separate written agreement that also covers third-party obligations below |

`package.json` remains `"private": true` until the owner publishes under a chosen distribution model.

## 2. ffmpeg.wasm / `@ffmpeg/core` (GPL-2.0-or-later) — web build

**Strategy: accept GPL obligations for the browser evaluation build; do not ship the wasm core in the desktop commercial bundle.**

| Path | Approach |
|------|----------|
| Browser / web | Distributes `@ffmpeg/core` (GPL-2.0-or-later FFmpeg build). Ship `THIRD_PARTY_NOTICES.md`, keep source offer (npm package + this repo’s copy script), and keep About → third-party list accurate. |
| Desktop | `pnpm build:desktop` runs `scripts/prune-desktop-assets.mjs` so `out/` does **not** contain `ffmpeg/` wasm. Desktop rendering uses a user- or sidecar-supplied FFmpeg binary (see §3). |

Compatible application licence for a product that **distributes** the GPL core to end users must itself allow the GPL distribution of that component. Sale positioning:

- **Browser evaluation build** — free/eval channel with GPL notices.
- **Desktop commercial build** — preferred paid SKU; no wasm core; disclose system/sidecar FFmpeg licence separately.

## 3. Desktop FFmpeg

- Desktop resolves `ffmpeg` / `ffprobe` from `PATH` (sidecar bundling deferred).
- **Minimum policy (sale readiness):** FFmpeg **4.4+** with **libx264**. `export_capabilities` refuses export when missing, too old, or lacking libx264; WebM is offered only when `libvpx-vp9` is present.
- Do **not** bundle an FFmpeg binary until its exact configure line and licence (LGPL vs GPL) are recorded in `third-party-licenses.md`.
- Render plan codecs (`libx264`, optional `libvpx-vp9`) imply a GPL-enabled FFmpeg when those encoders are used.

## 4. Owner checklist before any paid distribution

1. Set `[COPYRIGHT_HOLDER]` in `LICENSE` and About copy.
2. Legal review of GPL web distribution vs desktop-only commercial SKU.
3. Generate `Cargo.lock`, inventory Rust crates, add full texts to installer / `THIRD_PARTY_NOTICES.md`.
4. Confirm patent posture for H.264/H.265 in target jurisdictions.

## 5. Related files

- `LICENSE` — proprietary placeholder with `[COPYRIGHT_HOLDER]`
- `THIRD_PARTY_NOTICES.md` — end-user notices (GPL core, fonts, MIT wrappers)
- `docs/release/third-party-licenses.md` — engineering inventory
- `docs/SALE-READINESS.md` — buyer one-pager
