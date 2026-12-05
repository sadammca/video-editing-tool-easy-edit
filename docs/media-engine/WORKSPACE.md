# Local Workspace

## Canonical layout

Folders are PascalCase and shared by all adapters (`src/config/app.ts`):

```
VideoStudio/
  Projects/<projectId>/project.json
  Imports/Images/
  Imports/Videos/
  Imports/Audio/
  Exports/
  Temporary/
  Workspace-Settings/
  Workspace-Settings/Thumbnails/
```

`Workspace-Settings/Thumbnails/` is the canonical thumbnail cache location.
`Exports/` exists for a future implemented export pipeline; this phase does not
write fake output there.

## Browser modes

- `browser-opfs` (default): stored in origin-private file system under
  `browser://opfs/VideoStudio`. It survives reloads but is controlled by browser
  storage eviction and clearing site data.
- `browser-fsa`: an optional File System Access directory handle, persisted in
  IndexedDB. The root is exposed as `browser://fsa/<folder-name>`.
- Browser workspaces are labelled "Browser storage" or "Browser folder". They
  are never presented as native desktop folders.

## Lifecycle

1. `BrowserWorkspaceService.getLastWorkspace()` restores a permitted FSA handle or
   opens the OPFS root.
2. `WorkspaceProvider` validates existence and inspects required directories.
3. Missing directories are created by `initializeWorkspace`.
4. `ProjectsProvider` loads project JSON from `Projects/`.
5. Missing or unreadable individual projects are skipped without hiding the rest.

## Permissions

FSA write permission is requested only when the user selects a folder. If
permission is later revoked, the workspace is reported unavailable rather than
falling back to native claims.

## Desktop

The same layout constants and `WorkspaceService` contract are used, but
`src-tauri` has no commands yet. Desktop calls fail explicitly and are documented
as unavailable until the Rust backend exists.
