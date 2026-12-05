# Media Engine Architecture

> Phase 04 status: browser media import, metadata, thumbnails, preview and relink are implemented. Desktop/Rust and FFmpeg remain unavailable. See `docs/media-engine/ARCHITECTURE.md`.

> Phase 01 deliverable. Defines the adapter-based media processing architecture.
> No media engine code is implemented in Phase 01; this is the interface contract.

## 1. Goals

- One UI, two execution environments (browser and native desktop).
- The UI communicates **only through shared TypeScript interfaces**.
- **No FFmpeg (or any native process) invoked directly inside React components.**
- Media processing is isolated behind adapters so the engine can evolve independently of
  the UI.

## 2. Architecture overview

```
                 ┌─────────────────────────────┐
                 │   React components / UI     │
                 └──────────────┬──────────────┘
                                │ shared interfaces (src/types/adapter.ts)
                                ▼
                 ┌─────────────────────────────┐
                 │   MediaEngine (facade)      │
                 │   src/lib/media-engine      │
                 └──────────────┬──────────────┘
                    ┌───────────┴───────────┐
                    ▼                       ▼
        ┌───────────────────┐   ┌────────────────────────┐
        │ BrowserMediaAdapter│   │ NativeDesktopMediaAdapter│
        │ (Web APIs)         │   │ (Tauri commands / FFmpeg)│
        └───────────────────┘   └────────────────────────┘
```

The **facade** selects and delegates to the active adapter. UI depends on the facade and
shared interfaces only.

## 3. Shared TypeScript interfaces

All contracts live in `src/types` and are environment-agnostic. Core shapes:

```ts
// src/types/adapter.ts (illustrative contract — not implemented)

export interface MediaEngine {
  probe(input: ProbeInput): Promise<MediaProbe>;
  importAssets(input: ImportInput): Promise<MediaAsset[]>;
  trim(input: TrimJob): Promise<JobHandle>;
  addOverlay(input: OverlayJob): Promise<JobHandle>;
  addWatermark(input: WatermarkJob): Promise<JobHandle>;
  processAudio(input: AudioJob): Promise<JobHandle>;
  export(input: ExportJob): Promise<JobHandle>;
  cancel(jobId: string): Promise<void>;
  onProgress(jobId: string, cb: (p: JobProgress) => void): Unsubscribe;
  capabilities(): MediaCapabilities;
}
```

Each adapter (`BrowserMediaAdapter`, `NativeDesktopMediaAdapter`) **implements this same
interface**. Components receive a `MediaEngine` via context/hook (`useMediaEngine`) and
never import a concrete adapter.

### Supporting types (`src/types/media.ts`, `timeline.ts`, `export.ts`)

- `MediaAsset` — id, path/url, kind (video/audio/image), duration, dimensions, codec.
- `MediaProbe` — duration, streams, frame rate, bitrate, resolution.
- `TrimJob` — inputs, in/out timecodes.
- `OverlayJob` — asset, position, scale, opacity, timing.
- `WatermarkJob` — source, corner/position, opacity, scale.
- `AudioJob` — track operations, gain, mute, fades.
- `ExportJob` — target, format, resolution, bitrate, destination.
- `JobHandle` — `{ jobId: string }`.
- `JobProgress` — `{ jobId, phase, percent, message? }`.
- `MediaCapabilities` — feature flags the active adapter supports.

## 4. Browser media adapter

Implements the interface using browser capabilities only.

| Operation | Browser approach |
| --- | --- |
| Probe | `<video>`/`<audio>` metadata + `MediaSource`/WebCodecs where available |
| Preview | HTML5 media elements, Canvas/WebGL compositing |
| Trim/overlay/watermark preview | Client-side rendering (Canvas/WebGL) |
| Export | `MediaRecorder` / WebCodecs where supported; degraded quality vs. native |
| File access | File System Access API / object URLs (no direct disk control) |

**Capabilities:** suitable for preview and lightweight exports. No real FFmpeg, no
arbitrary codec support. `capabilities()` reports limitations so the UI can adapt (e.g.
disable unsupported export formats).

## 5. Native desktop media adapter

Implements the same interface by delegating to **Tauri commands** backed by Rust + FFmpeg.

| Operation | Native approach |
| --- | --- |
| Probe | `probe_media` command → FFprobe |
| Trim/overlay/watermark/audio | `run_ffmpeg` command → FFmpeg job |
| Export | `export_project` command → FFmpeg pipeline |
| Progress | Tauri events (`job_progress`) mapped to `onProgress` |
| File access | Workspace-scoped commands (see [TAURI-INTEGRATION.md](./TAURI-INTEGRATION.md)) |

**Capabilities:** full codec support, deterministic output, hardware acceleration where
available. The UI must not assume native-only capabilities when running in the browser;
branch on `capabilities()`.

## 6. Facade and adapter selection

```ts
// src/lib/media-engine/index.ts (conceptual)
export function createMediaEngine(): MediaEngine {
  return isTauri() ? new NativeDesktopMediaAdapter() : new BrowserMediaAdapter();
}
```

- A single `MediaEngineProvider` (client component) instantiates the engine once and
  exposes it through context.
- Hook: `useMediaEngine()` returns the active `MediaEngine`.
- Adapters are the **only** place that invokes Tauri or browser media APIs.

## 7. Rules

1. **No FFmpeg commands in React components.** UI dispatches jobs via `MediaEngine`.
2. **No concrete adapter imports in features/components.** Depend on interfaces.
3. **Contracts live in `src/types`**, shared by both adapters and UI.
4. **Capability-driven UI.** Enable/disable operations based on `capabilities()`.
5. **Long-running work is job-based.** `JobHandle` + `onProgress`; never block the UI
   thread on processing.
6. **Cancellation is first-class.** `cancel(jobId)` is available on every adapter.

## 8. Future extension points

- Additional adapters (e.g. a cloud render adapter) can implement the same interface.
- WebCodecs can upgrade the browser adapter's export quality without touching the UI.
- FFmpeg strategy (sidecar vs. external binary vs. WASM) is a native-adapter detail.

## 9. Non-goals for Phase 01

- No `MediaEngine` implementation, no adapters, no FFmpeg, no WebCodecs.
- Only the interface contracts and adapter boundaries are defined here.