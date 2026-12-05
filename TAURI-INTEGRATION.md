# Tauri Integration

> Phase 01 deliverable. Defines how the Tauri 2 (Rust) desktop shell wraps the shared
> Next.js frontend. No Tauri commands are implemented in Phase 01; this is the contract.

## 1. Desktop architecture

- **Shell:** Tauri 2 with a **Rust** backend.
- **Frontend:** the *same* Next.js App Router application used for the web build. No
  separate React app, no Vite primary framework.
- The desktop app loads the **statically exported** Next.js output from `out/` (see §2).
- Rust owns all privileged operations: filesystem, FFmpeg, workspace selection, project
  storage, and export management.

```
┌───────────────────────────────────────────────┐
│ Tauri 2 WebView                                │
│  └── Next.js static export (out/)              │
│        └── React UI + TypeScript adapters      │
│              │  invoke()                        │
│              ▼                                  │
│ Tauri IPC (commands)                            │
│  └── Rust backend                               │
│        ├── workspace / file management          │
│        ├── FFmpeg processing (sidecar/process)  │
│        ├── project storage (JSON + SQLite)      │
│        └── export management                    │
└───────────────────────────────────────────────┘
```

## 2. Next.js static export compatibility — evaluation

The desktop shell must serve a static bundle without a Node.js server. The relevant
Next.js constraints:

| Requirement | Status | Mitigation |
| --- | --- | --- |
| `output: "export"` static build | **Required** | Enable in the desktop build config |
| No Route Handlers / Server Actions at runtime | **Required** | All mutations go via Tauri commands |
| No `dynamic = "force-dynamic"` / `revalidate` runtime behavior | **Required** | Editor routes are static SPA-like |
| No middleware-backed auth | **Required** | No server auth; desktop is local |
| Client-side data access only | **Required** | Adapters call Tauri `invoke` |
| `next/image` optimization | Limited | Use `unoptimized: true` or plain `<img>` |
| Dynamic route params (`[projectId]`) | Supported | Static export needs known params or client-side resolution |

### Decision: static export is viable

The editor is a client-heavy interactive application with local persistence, which aligns
well with static export. **Long-term decision: keep the shared editor subtree fully
static-export compatible.** The web build may add web-only server features, but those
features must live behind a boundary and must never be imported by shared editor code.

### Static export caveats and resolutions

1. **Dynamic routes** — `[projectId]` cannot be enumerated at build time for a local app.
   Resolve `projectId` on the client from the URL and load the project through the storage
   adapter after hydration. No `generateStaticParams` dependency for editor routes.
2. **Base path / asset paths** — use relative asset handling compatible with the Tauri
   custom protocol (`tauri://localhost` / `http://tauri.localhost`).
3. **Image optimization** — disable server image optimization (`images.unoptimized`).
4. **Trailing slashes / routing** — static export emits `.html` files; ensure client-side
   navigation (Link) handles this and configure the Tauri asset protocol accordingly.

## 3. Tauri commands (contract)

Commands are grouped by capability. Each has a typed request/response matching the shared
TypeScript contracts in `src/types`.

| Command | Purpose | Input | Output |
| --- | --- | --- | --- |
| `select_workspace` | Open a native folder picker and set the active workspace | `{ initialDir?: string }` | `{ path: string }` |
| `get_workspace` | Return the current/last workspace | — | `{ path: string \| null }` |
| `list_workspace_files` | Enumerate imported assets in the workspace | `{ workspace: string }` | `FileEntry[]` |
| `import_media` | Copy/register external files into the workspace | `{ sourcePaths: string[] }` | `MediaAsset[]` |
| `delete_media` | Remove an asset from the workspace | `{ assetId: string }` | `{ ok: boolean }` |
| `read_project` | Load project JSON (and index metadata) | `{ projectId: string }` | `ProjectConfig` |
| `write_project` | Persist project JSON atomically | `{ project: ProjectConfig }` | `{ ok: boolean }` |
| `list_projects` | Query the SQLite project index | `{ limit?, offset? }` | `ProjectSummary[]` |
| `probe_media` | Run FFprobe to extract metadata | `{ path: string }` | `MediaProbe` |
| `run_ffmpeg` | Execute an FFmpeg operation (trim/overlay/watermark/audio) | `FfmpegJob` | `JobHandle` |
| `cancel_job` | Cancel a running FFmpeg job | `{ jobId: string }` | `{ ok: boolean }` |
| `export_project` | Run the export pipeline to the chosen destination | `ExportRequest` | `JobHandle` |
| `job_progress` | Subscribe to job progress events | `{ jobId: string }` | event stream |

> Command signatures above are illustrative contracts, not implementations. Exact names
> may be refined when implemented, but the capability set and boundaries are fixed.

### Command rules

- **No FFmpeg inside React.** All FFmpeg execution is a Rust command. UI dispatches jobs
  through the media-engine adapter and observes progress events.
- Commands are **typed end-to-end**: shared TS types mirror Rust `serde` structs.
- Long-running work returns a `JobHandle`; progress is delivered via Tauri events, not
  blocking IPC.
- Errors are returned as structured `Result` errors mapped to typed TS error unions.

## 4. Security and capabilities

- Use Tauri 2 **capabilities/permissions** to scope filesystem access to the selected
  workspace and export destinations.
- The webview has no direct filesystem access; only allow-listed commands can touch disk.
- FFmpeg runs as a **managed sidecar** or external process launched by Rust, with paths
  validated against the active workspace.

## 5. Build and packaging

| Concern | Approach |
| --- | --- |
| Frontend build | `next build` with `output: "export"` → `out/` |
| Tauri config | `frontendDist` points at the static export directory |
| Dev workflow | Run Next dev server for web iteration; Tauri can point at dev server or exported bundle |
| Static export toggle | Environment-driven Next config so the web build is unaffected |
| Platform targets | macOS (darwin), Windows, Linux via Tauri bundler |

### Suggested Next config strategy (conceptual)

```ts
// next.config.ts (conceptual — not implemented in Phase 01)
const isDesktop = process.env.BUILD_TARGET === "desktop";
export default {
  output: isDesktop ? "export" : undefined,
  images: { unoptimized: isDesktop },
};
```

## 6. Adapter selection

At runtime the UI chooses an adapter based on environment:

```
if (isTauri()) → NativeDesktopMediaAdapter  (invoke commands)
else           → BrowserMediaAdapter        (browser APIs)
```

Both implement the same TypeScript interfaces defined in
[MEDIA-ENGINE-ARCHITECTURE.md](./MEDIA-ENGINE-ARCHITECTURE.md). Components always consume
the interface, never the concrete adapter.

## 7. Non-goals for Phase 01

- No Rust commands implemented.
- No Tauri config/packaging executed.
- No sidecar binaries bundled.

Only the integration contract above is established.
