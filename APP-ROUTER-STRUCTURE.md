# App Router Structure

> Phase 01 deliverable. Defines the route tree, layouts, and ownership of each directory.
> This is a structural contract; no routes are implemented in Phase 01.

## 1. Route tree

```
src/app/
├── layout.tsx              # Root layout: html/body, global providers, fonts, theme
├── page.tsx                # Landing / redirect entry
├── globals.css             # (or re-export from src/styles)
├── dashboard/
│   └── page.tsx            # Recent projects, workspace status, quick actions
├── projects/
│   ├── page.tsx            # Project list / index
│   └── [projectId]/
│       └── page.tsx        # Project detail / open project
├── editor/
│   └── [projectId]/
│       └── page.tsx        # Full-screen editor for a project
└── settings/
    └── page.tsx            # Preferences, workspace selection, export defaults
```

All routes inside the app shell are Client Components at their interactive boundary.
Route segments keep server-only imports out to preserve static export compatibility.

## 2. Layout hierarchy

```
RootLayout (app/layout.tsx)
├── global providers: theme, toast, tooltip, query/state providers
├── <html>, <body>, font setup, metadata
│
├── DashboardLayout (app/dashboard/layout.tsx)
│   └── sidebar + top bar shell for dashboard/projects/settings
│
├── EditorLayout (app/editor/layout.tsx)
│   └── full-viewport editor chrome: toolbar, side panels, timeline, preview
│
└── SettingsLayout (app/settings/layout.tsx)
    └── settings navigation + content area
```

- **Root layout** is the only place `html`/`body` exist.
- **Editor layout** intentionally breaks out of the dashboard sidebar to provide an
  immersive, full-screen editing surface.
- Layouts own persistent chrome; pages own route-specific content.

## 3. Directory contracts

### `src/app/`
Routing only. Pages compose feature components. Pages must not contain media-processing
or storage logic; they wire features to adapters via hooks.

### `src/components/`
| Folder | Responsibility |
| --- | --- |
| `layout/` | App shell: sidebar, top bar, panel containers, resizable splits |
| `editor/` | Editor chrome: preview player, properties panel, toolbar |
| `timeline/` | Timeline track, clip, playhead, ruler, zoom controls |
| `media/` | Media library grid/list, asset cards, drag sources |
| `ui/` | shadcn/ui primitives (button, dialog, tabs, slider, etc.) |

### `src/features/`
Feature modules, each self-contained with its own components, hooks, and state:

| Feature | Responsibility |
| --- | --- |
| `media-library/` | Import, browse, and organize assets |
| `video-editor/` | Editor orchestration and selection state |
| `watermark/` | Watermark configuration and placement |
| `trimming/` | Trim in/out points and cut operations |
| `overlays/` | Text/image overlays and positioning |
| `audio/` | Audio tracks, volume, mute, waveform config |
| `export/` | Export settings, job dispatch, progress |

### `src/lib/`
| Folder | Responsibility |
| --- | --- |
| `media-engine/` | Adapter interfaces + browser/native implementations |
| `storage/` | Project JSON, SQLite index, filesystem persistence |
| `workspace/` | Workspace selection and last-workspace persistence |
| `utilities/` | Pure helpers (timecode, ids, formatting, guards) |

### `src/hooks/`
Cross-feature React hooks (e.g. `useWorkspace`, `useMediaAdapter`, `useExportJob`).

### `src/types/`
Shared TypeScript contracts:
- `project.ts` — project configuration shape.
- `media.ts` — media asset types.
- `timeline.ts` — tracks, clips, timing.
- `adapter.ts` — media adapter interface.
- `export.ts` — export job and settings types.

### `src/styles/`
Global stylesheet entry, Tailwind directives, CSS variables / design tokens.

## 4. Navigation model

- `/` → dashboard (or redirect to `/dashboard`).
- `/dashboard` → overview and entry points.
- `/projects` → project index; `/projects/[projectId]` → project detail.
- `/editor/[projectId]` → editor, launched from dashboard or project detail.
- `/settings` → preferences and workspace selection.

`projectId` is a route param consumed by the project/editor pages; it maps to the project
configuration stored by the storage layer. See [STORAGE-ARCHITECTURE.md](./STORAGE-ARCHITECTURE.md).

## 5. Boundaries and constraints

- Routes must not import server-only Next.js APIs in any segment shared with the desktop
  static export.
- Pages are thin: routing + composition only.
- Feature logic lives in `src/features`; framework-agnostic logic in `src/lib`.
- No FFmpeg, Tauri, or filesystem calls inside components or pages — always via adapters
  from `src/lib`.
