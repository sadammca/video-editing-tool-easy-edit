# Project Storage Architecture

Path helpers live in `src/lib/workspace/workspace-layout.ts` (`buildProjectDirectories`, `ensureProjectDirectoryStructure`, `recentProjectsFilePath`) and mirror Rust directory creation in `src-tauri/src/commands/projects.rs` (`ensure_project_subdirectories`).

## Per-Project Directory Layout

```text
<WorkspaceRoot>/
├── Projects/<projectId>/
│   ├── project.json       # Full ProjectConfig + ProjectComposition
│   ├── metadata.json      # Lightweight ProjectSummary for fast dashboard listing
│   ├── thumbnail.jpg      # Placeholder SVG or custom thumbnail asset
│   ├── backups/           # index.json + bkp_<id>.json checkpoints
│   ├── recovery/          # snapshot.json crash recovery payload
│   ├── cache/             # Local transient project cache
│   ├── exports/           # history.json export log (not exported videos themselves)
│   └── logs/              # activity.json lifecycle audit events
├── Imports/{Images,Videos,Audio}/
├── Exports/               # Default exported media output folder
└── Workspace-Settings/
    └── recent-projects.json
```

Source media files remain in `Imports/` or user folders and are never stored inside JSON; deleted projects remove only `Projects/<projectId>/`.
