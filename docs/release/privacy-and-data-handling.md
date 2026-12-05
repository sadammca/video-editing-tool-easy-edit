# Privacy and Data Handling — Video Studio 0.1.0

This document states what the application does with data, based on inspecting the source (Dec 2026). It does not claim "zero network" without qualification; see section 3.

## 1. What the app stores and where

| Data | Where | Notes |
|------|-------|-------|
| Project files `Projects/<id>/project.json` (+ `metadata.json`, backups, recovery snapshots, export history, logs) | The workspace: browser OPFS (`browser://opfs/VideoStudio`), an optional browser-chosen folder (`browser://fsa/<folder>`), or a native workspace folder on desktop | JSON only. Media metadata and references, never binary media inside `project.json` |
| Imported media | Copied into the workspace on import (browser) or referenced by path (desktop) | Originals are never deleted when a project reference is removed |
| Exported videos | Workspace `Exports/` folder; in the browser also offered as a download | Created locally |
| Browser folder permission handle | IndexedDB (`browser-runtime.ts`) | Only so the chosen folder can be reopened; it is a handle, not file content |
| Temporary render files | Workspace `Temporary/` (tracked in a manifest; cleanup removes only tracked files) | |
| Preferences | Not persisted (Settings defaults reset on reload) | |

There is **no** account, sign-in, cloud storage, sync, upload, remote backup, subscription or remote media processing in the code. Original media and project files stay on the user's device.

## 2. What was checked

- Source search for `http(s)://` URLs in `src/`, `src-tauri/src/` and `next.config.ts` (excluding schema/namespace strings): **none**.
- Source search for `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`: one `fetch`, same-origin, for the bundled font `/ffmpeg/fonts/Inter-Regular.ttf` in the browser export service.
- No analytics, tracking, advertising or CDN references in `src/`, `next.config.ts` or `package.json`.
- No cookies, `localStorage` or `sessionStorage` use in `src/`.
- No `.env` files and no keys or secrets in the repository.
- The ffmpeg.wasm worker and wasm are loaded from the app's own origin (`/ffmpeg/...`), not a CDN.
- Browser DevTools: during the exports performed for QA, the only failing request was `/favicon.ico` (404, the app ships no icon). No third-party requests were observed in that session. A full network capture across all screens was **not** performed.

## 3. Qualifications (read before making any privacy claim)

1. **Build tooling telemetry.** The Next.js CLI has anonymous telemetry that is **enabled** on the machine used for this audit (`next telemetry status` -> Enabled). It runs when developers run `next dev`/`next build`, not in the shipped app. Set `NEXT_TELEMETRY_DISABLED=1` (or run `pnpm exec next telemetry disable`) in the release build environment.
2. **Hosting.** If the web build is deployed to a server, that server (not this code) sees ordinary request metadata (IP address, requested URLs, user agent). The app does not add tracking, but hosting logs are outside this repository.
3. **Desktop FFmpeg.** FFmpeg is launched as a local process. FFmpeg can open network protocols if given a network URL as input; the app passes only local paths, but the Rust command does not enforce this (see `security-audit.md` S-2). Until S-2 is fixed, "no network access from FFmpeg" must not be claimed as enforced.
4. **Logs.** Export error messages include the last lines of FFmpeg output, which can contain local file names. These stay on the device unless the user copies them into a bug report.
5. **Desktop webview.** The Tauri webview has a CSP limiting loads to the app origin and local assets, but the CSP has not been verified on a built app (`security-audit.md` S-8).

## 4. Permitted wording

Accurate: "Video Studio has no accounts and no cloud features. Your media and projects are stored on your device. The app code makes no requests to third-party services."

Not yet accurate: "Video Studio never connects to the internet" or "FFmpeg cannot access the network".

## 5. User controls

- Project removal deletes only the project reference/folder, never the original media.
- "Clean temporary files" (Settings) removes tracked temporary files only.
- Browser storage can be cleared through the browser's site-data controls; exported files saved to a chosen folder are ordinary files the user manages.
