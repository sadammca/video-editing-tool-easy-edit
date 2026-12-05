# Platform Support — Video Studio 0.1.0

A platform is listed as supported **only** if it was built and tested. Nothing in this table is claimed beyond its "Evidence" column.

| Platform / runtime | Build | Tested | Supported? | Evidence |
|--------------------|-------|--------|------------|----------|
| Web (browser) on macOS 15.x (Darwin 24.6), Apple Silicon (arm64), Google Chrome (stable channel via Playwright `channel: "chrome"`) | `pnpm build` passes; run with `pnpm dev` | Unit, Playwright e2e, manual export verification (MP4) | **Yes, as a pre-release (0.1.0)** | `final-release-audit.md` |
| Web on Chromium (Playwright bundled) | `pnpm build` | Playwright e2e (8/8) | Yes for the e2e-covered flows only | `final-release-audit.md` |
| Web on Safari, Firefox, Edge | — | Not tested | **No** | OPFS, File System Access and WebAssembly behaviour not checked |
| Web on Windows / Linux | — | Not tested | **No** | |
| Web on mobile browsers | — | Not tested; the editor is a desktop layout (minimum 1024x700) | **No** | |
| Desktop (Tauri 2) macOS | Not built (no Rust toolchain) | No | **No** | `src-tauri/` exists and is configured; unexecuted |
| Desktop (Tauri 2) Windows | Not built | No | **No** | |
| Desktop (Tauri 2) Linux | Not built | No | **No** | |

## Browser requirements (derived from the code, tested only on Chrome)

- WebAssembly (browser export is available only if `typeof WebAssembly !== "undefined"`).
- OPFS (`navigator.storage.getDirectory`) for the default workspace; File System Access API for an optional folder (Chromium browsers).
- IndexedDB for remembering the chosen folder.
- Enough memory for ffmpeg.wasm: about 2 GB heap limit; the export dialog warns for 4K, over 5 minutes, or very large pixel-seconds.

## Desktop requirements (when built)

- `ffmpeg` (and optionally `ffprobe`) on `PATH`. A libx264-capable build is needed for MP4/MOV, libvpx-vp9 for WebM.
- A Rust toolchain and the Tauri 2 prerequisites to build.

## Test machine

macOS 15.x (Darwin 24.6.0), arm64, Node v24.23.0, pnpm 12.26.0, Chrome (system stable). This is the only environment used.
