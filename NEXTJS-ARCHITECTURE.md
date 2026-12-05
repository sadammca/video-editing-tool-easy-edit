# Next.js Architecture

> Phase 01 deliverable. This document defines the frontend architecture for Video Studio.
> No application features are implemented in Phase 01; this is a technology contract.

## 1. Framework

| Concern | Decision |
| --- | --- |
| Application framework | **Next.js** (App Router) |
| Rendering library | **React** |
| Language | **TypeScript** (strict) |
| Styling | **Tailwind CSS** |
| Component primitives | **shadcn/ui** |
| Icons | **Lucide React** |

### Explicit exclusions

- **No Vite** as the primary application framework.
- **No separate React application.** The web app and the Tauri desktop shell share the
  same Next.js codebase.
- **No additional parallel frontend scaffold** (e.g. a standalone CRA/Vite app for desktop).

The single source of truth for the UI is the Next.js App Router project described here.

## 2. App Router

Video Studio uses the Next.js **App Router** (`src/app`). It provides:

- File-system routing with nested layouts.
- Server and Client Components with explicit boundaries.
- Route-level code splitting and streaming.
- A stable layout model suitable for the editor chrome (sidebar, toolbar, timeline).

### Server vs. Client Components

The editor is an inherently client-side, stateful, interactive experience. The boundary
rule is:

- **Server Components by default** for static shells, metadata, and non-interactive layout.
- **Client Components only where interactivity or browser APIs are required** (timeline,
  preview player, media library interactions, workspace picker).
- The interactive editor surface is marked `"use client"` at the leaf layout boundary,
  not at the root, to keep the server tree small where possible.

### Important constraint for the desktop build

The Tauri desktop app reuses this Next.js frontend via **static export**
(`output: "export"`). Therefore:

- **Do not depend on Next.js server-only functionality** in any path used by desktop:
  Route Handlers that run a Node server, Server Actions with server-side mutations,
  `dynamic = "force-dynamic"`, middleware-backed auth, or anything requiring a Node
  runtime at request time.
- Data mutation and filesystem access go through **Tauri commands** and **client-side
  adapters**, never through Next.js server endpoints.
- Any server-only feature must be isolated behind a web-only boundary and must not be
  imported by shared editor code.

See [TAURI-INTEGRATION.md](./TAURI-INTEGRATION.md) for the static export evaluation and
the web/desktop build split.

## 3. Directory layout

The canonical structure (see [APP-ROUTER-STRUCTURE.md](./APP-ROUTER-STRUCTURE.md)):

```
src/
├── app/            # App Router routes and layouts
├── components/     # Presentation + composition
│   ├── layout/
│   ├── editor/
│   ├── timeline/
│   ├── media/
│   └── ui/         # shadcn/ui generated primitives
├── features/       # Domain modules (media-library, video-editor, ...)
├── lib/            # Framework-agnostic logic and adapters
│   ├── media-engine/
│   ├── storage/
│   ├── workspace/
│   └── utilities/
├── hooks/          # Reusable React hooks
├── types/          # Shared TypeScript types and contracts
└── styles/         # Global CSS / Tailwind entry
```

### Separation of concerns

- `app/` — routing, layouts, metadata. Thin. No business logic.
- `components/` — presentational and compositional UI. Consumes hooks and features.
- `features/` — feature-scoped state, orchestration, and UI composition.
- `lib/` — pure logic, adapters, storage, media-engine contracts. Framework independent.
- `types/` — shared contracts that both adapters and UI depend on.

A dependency rule applies: **UI → features → lib**. `lib/` must never import from
`components/` or `app/`.

## 4. TypeScript configuration

- `strict: true`.
- Path alias `@/*` → `src/*`.
- Shared domain contracts live in `src/types`; they are the single source of truth for
  data crossing the adapter boundary (browser vs. native).
- No `any` in contracts. Adapters implement shared interfaces.

## 5. Styling and UI system

- **Tailwind CSS** is the only styling approach for components.
- **shadcn/ui** primitives are copied into `src/components/ui` and customized locally
  (not consumed as an opaque dependency). They are the base for buttons, dialogs,
  dropdowns, tabs, sliders, tooltips, and forms.
- **Lucide React** is the only icon set.
- Design tokens are defined as CSS variables in `src/styles` and mapped into the
  Tailwind theme.

## 6. State and data flow

- **Local component state** for transient UI (hover, drag, panel toggles).
- **Feature stores** (in `src/features/*`) for editor/project state shared across the
  editor shell.
- **Adapter layer** (in `src/lib`) is the only place that talks to media processing and
  storage. React components never call FFmpeg, Tauri, or the filesystem directly.
- Server state is intentionally avoided for desktop parity; persistence goes through the
  storage adapter.

## 7. Build targets

Two build targets from one codebase:

| Target | Command (conceptual) | Output | Server dependency |
| --- | --- | --- | --- |
| Web | `next dev` / `next build` | Standard Next.js | Allowed only in web-only boundaries |
| Desktop | `next build` with `output: "export"` | Static `out/` consumed by Tauri | **None** |

The desktop build must remain compatible with static export at all times. This is enforced
by keeping editor code free of server-only imports.

## 8. Non-goals for Phase 01

- No routes are implemented beyond the scaffold contract.
- No editor, timeline, media engine, or FFmpeg logic is implemented.
- No Tauri commands are implemented.

These are documented as architecture and contracts only. Implementation begins in later
phases.
