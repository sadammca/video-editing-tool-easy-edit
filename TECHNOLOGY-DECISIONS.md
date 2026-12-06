# Technology Decisions

> Phase 01 deliverable. Record of framework and dependency decisions (ADR-style).
> Each decision lists context, the decision, and consequences.

## Decision log

### ADR-001 — Next.js App Router as the primary frontend

- **Context:** Easy Editing needs a modern, file-system-routed React framework suitable
  for a rich editor UI and statically exportable for a desktop shell.
- **Decision:** Use **Next.js with the App Router** as the single primary framework.
- **Consequences:**
  - One codebase serves both web and desktop.
  - App Router layouts map cleanly to the editor shell (sidebar, toolbar, timeline).
  - Must keep shared editor code static-export compatible.
- **Rejected:** Vite as primary framework; separate React app for desktop.

### ADR-002 — No Vite, no separate React application

- **Context:** Multiple scaffolds cause drift and duplicated components.
- **Decision:** **No Vite as the primary application framework.** **No separate React
  application.** The Next.js app is the only frontend.
- **Consequences:** Desktop reuses the Next.js build via static export; a single
  component and contract set is maintained.

### ADR-003 — TypeScript (strict)

- **Context:** Contracts cross the UI ↔ adapter ↔ Rust boundary; type safety prevents
  integration bugs.
- **Decision:** Use **TypeScript** with `strict: true`, path alias `@/* → src/*`, and
  shared contracts in `src/types`.
- **Consequences:** Adapters must conform to interfaces; Rust structs mirror TS types.

### ADR-004 — Tailwind CSS for styling

- **Context:** Need rapid, consistent, utility-first styling that co-locates with
  components and works well with shadcn/ui.
- **Decision:** Use **Tailwind CSS** as the sole styling system, with design tokens as CSS
  variables.
- **Consequences:** No CSS-in-JS or alternative styling frameworks; styling is
  utility-based and centralized tokens live in `src/styles`.
- **Rejected:** CSS-in-JS libraries, per-component CSS modules as primary approach.

### ADR-005 — shadcn/ui for component primitives

- **Context:** Need accessible, customizable primitives without heavy dependency lock-in.
- **Decision:** Use **shadcn/ui**, copied into `src/components/ui` and customized locally.
- **Consequences:** Components are owned in-repo (not an opaque package); upgrades are
  manual; consistent with Tailwind tokens.
- **Rejected:** Fully pre-packaged component libraries with fixed APIs.

### ADR-006 — Lucide React for icons

- **Context:** Need a consistent, tree-shakeable, well-maintained icon set.
- **Decision:** Use **Lucide React** as the only icon library.
- **Consequences:** Icons are imported as React components; no mixed icon sets.

### ADR-007 — Tauri 2 (Rust) for the desktop shell

- **Context:** Need a lightweight desktop shell with privileged native access (filesystem,
  FFmpeg) and small footprint, reusing the web frontend.
- **Decision:** Use **Tauri 2 with Rust**, wrapping the static Next.js export.
- **Consequences:** Rust owns privileged operations via commands; frontend stays
  web-standard; static export compatibility is mandatory.
- **Rejected:** Electron (heavier, Node runtime), fully native UI (no frontend reuse).

### ADR-008 — Next.js static export for desktop

- **Context:** Tauri needs a static bundle; a Node server is not available in the WebView
  at runtime.
- **Decision:** Build the desktop frontend with `output: "export"` and avoid server-only
  Next.js features in shared editor code.
- **Consequences:** No Route Handlers/Server Actions/middleware in shared paths; dynamic
  route params resolved client-side; image optimization disabled.
- **Evaluation:** Viable, because the editor is client-stateful and locally persisted. See
  [TAURI-INTEGRATION.md](./TAURI-INTEGRATION.md) §2.

### ADR-009 — Tauri commands for privileged operations

- **Context:** The WebView must not directly access the filesystem or spawn processes.
- **Decision:** Expose Rust **Tauri commands** for workspace selection, local file
  management, FFmpeg processing, project storage, and export management.
- **Consequences:** Typed IPC contracts; capability-scoped filesystem access; long jobs
  return handles and stream progress via events.

### ADR-010 — Adapter pattern for media processing

- **Context:** Two runtimes (browser vs. native) with very different capabilities.
- **Decision:** Define shared TypeScript interfaces; implement a **BrowserMediaAdapter**
  and a **NativeDesktopMediaAdapter**; select at runtime via a facade.
- **Consequences:** UI depends only on interfaces and `capabilities()`; **no FFmpeg in
  React components**; adapters are swappable.
- **See:** [MEDIA-ENGINE-ARCHITECTURE.md](./MEDIA-ENGINE-ARCHITECTURE.md).

### ADR-011 — No FFmpeg execution inside React

- **Context:** Native process execution in components breaks portability and testability.
- **Decision:** All FFmpeg runs behind the native adapter via Tauri commands.
- **Consequences:** Components dispatch jobs and observe progress; the engine stays
  environment-agnostic.

### ADR-012 — Storage: JSON + SQLite + filesystem

- **Context:** Need human-portable projects, fast listing, and real file handling.
- **Decision:** **JSON** for project configuration (source of truth), **SQLite** for the
  project index where required, **local filesystem** for assets/exports, and persist the
  **last selected workspace**.
- **Consequences:** Index is derived and rebuildable; atomic JSON writes; workspace-relative
  paths; schema versioning with migrations.
- **See:** [STORAGE-ARCHITECTURE.md](./STORAGE-ARCHITECTURE.md).

### ADR-013 — Workspace-centric data model

- **Context:** Users need a clear, portable home for projects and media.
- **Decision:** All data lives under a user-selected **workspace** root; the last workspace
  is persisted and restored on launch.
- **Consequences:** Portable workspaces; scoped filesystem permissions; path-traversal
  validation.

## Dependency summary

| Category | Choice |
| --- | --- |
| Framework | Next.js (App Router) |
| UI library | React |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS |
| Components | shadcn/ui |
| Icons | Lucide React |
| Desktop shell | Tauri 2 + Rust |
| Media processing | FFmpeg/FFprobe via Tauri commands (native), Web APIs (browser) |
| Project config | JSON |
| Project index | SQLite |
| Assets/exports | Local filesystem |
| Persistence of workspace | Local config / localStorage |

## Explicitly not used

- Vite as primary application framework.
- A separate/duplicate React application.
- Server-only Next.js features in shared/desktop code paths.
- FFmpeg invocation inside React components.

## Phase 01 scope

This phase produces **architecture documents and contracts only**. No application
features, routes, adapters, commands, or storage code are implemented here.
