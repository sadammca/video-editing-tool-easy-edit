# Storage Architecture

> Phase 04 status: browser projects/media persist in OPFS or an FSA folder under the canonical layout. Desktop Rust persistence is still unimplemented. See `docs/media-engine/WORKSPACE.md`.

> Phase 01 deliverable. Defines how Easy Editing persists projects, assets, and
> workspace state. No storage code is implemented in Phase 01; this is the contract.

## 1. Storage layers

| Layer | Technology | Purpose |
| --- | --- | --- |
| Project configuration | **JSON** | Human-readable, portable project definition |
| Project index | **SQLite** | Fast listing/querying of projects (metadata) |
| Assets & exports | **Local filesystem** | Imported media and rendered output |
| Workspace preference | **Local config** | Persist the last selected workspace |

All disk access is mediated by the storage adapter. Components and features never touch
the filesystem directly.

## 2. Workspace model

A **workspace** is a user-selected root directory that contains all data for the app.

```
<workspace>/
├── projects/
│   ├── <projectId>/
│   │   ├── project.json      # Canonical project configuration
│   │   └── thumbnails/
├── media/
│   ├── video/
│   ├── audio/
│   └── images/
└── exports/
```

- The workspace root is chosen via a native folder picker (Tauri `select_workspace`).
- All project and asset paths are **relative to the workspace** so the workspace is
  portable.
- The web adapter uses a virtual/in-memory or browser-storage workspace with the same
  logical layout (see §6).

## 3. Project configuration (JSON)

The canonical, portable project definition is JSON at
`<workspace>/projects/<projectId>/project.json`.

```jsonc
// project.json (illustrative contract — not implemented)
{
  "schemaVersion": 1,
  "id": "prj_01H...",
  "name": "My Project",
  "createdAt": "2026-01-01T00:00:00Z",
  "updatedAt": "2026-01-01T00:00:00Z",
  "settings": {
    "width": 1920,
    "height": 1080,
    "fps": 30
  },
  "media": [
    { "id": "med_01H...", "relPath": "media/video/clip.mp4", "kind": "video" }
  ],
  "timeline": {
    "tracks": [
      { "id": "trk_01H...", "type": "video", "clips": [] }
    ]
  },
  "overlays": [],
  "watermark": null,
  "audio": [],
  "exportDefaults": { "format": "mp4", "codec": "h264" }
}
```

Rules:

- **JSON is the source of truth** for a project. SQLite never stores the full config, only
  a searchable index.
- Writes are **atomic**: write to a temp file, then rename, so a crash cannot corrupt the
  project.
- `schemaVersion` enables forward migrations.
- JSON is versioned in spirit with the schema number; migrations are explicit.

## 4. Project index (SQLite)

SQLite accelerates listing and querying. It is a **derived index**, rebuildable from JSON.

```sql
-- Illustrative schema — not implemented
CREATE TABLE projects (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  rel_path     TEXT NOT NULL,
  width        INTEGER,
  height       INTEGER,
  duration_ms  INTEGER,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE media (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  rel_path    TEXT NOT NULL,
  kind        TEXT NOT NULL
);
```

- The index lives at `<workspace>/.videostudio/index.db` (app-owned, not user-facing).
- On startup, the index can be reconciled against `projects/*/project.json` to recover
  from drift.
- SQLite is used **where required** for performance (dashboard lists, recent projects,
  search); it is not the authoritative data store.

## 5. Workspace preference (last selected)

- Persist the last selected workspace path in a small local config file or app config
  store owned by the desktop shell (e.g. a JSON settings file in the OS app-config dir).
- On launch: read the last workspace → validate it exists → load its project index.
- If missing/invalid, prompt the user to select a workspace.
- The web adapter persists the equivalent preference in `localStorage`.

### Workspace adapter contract

```ts
// src/types/workspace.ts (illustrative)
export interface WorkspaceStore {
  getLastWorkspace(): Promise<string | null>;
  setLastWorkspace(path: string): Promise<void>;
  selectWorkspace(): Promise<string | null>; // native picker or virtual
}
```

## 6. Adapters and parity

Storage follows the same adapter pattern as the media engine:

| Capability | Native (Tauri/Rust) | Browser |
| --- | --- | --- |
| Project JSON | Filesystem read/write | IndexedDB / OPFS |
| SQLite index | Rust `rusqlite` | In-memory / IndexedDB index |
| Assets | Workspace filesystem | OPFS / IndexedDB blobs |
| Exports | Workspace `exports/` | Browser download |
| Last workspace | OS config file | `localStorage` |

UI consumes a shared `ProjectStore` / `WorkspaceStore` interface. Concrete persistence is
adapter-specific and never referenced directly by components.

```ts
// src/types/storage.ts (illustrative)
export interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  read(projectId: string): Promise<ProjectConfig>;
  write(project: ProjectConfig): Promise<void>;
  delete(projectId: string): Promise<void>;
}
```

## 7. Data integrity and safety

- **Atomic writes** for JSON (temp file + rename).
- **Schema versioning** with explicit migrations.
- **Index reconciliation** from JSON on startup to self-heal.
- **Path validation**: all paths resolved relative to the workspace; reject traversal
  outside the workspace root.
- **No secrets** stored in project JSON or the index.

## 8. Non-goals for Phase 01

- No filesystem, SQLite, or IndexedDB code implemented.
- No migrations executed.
- Only the storage contract, layout, and adapter boundaries are defined here.