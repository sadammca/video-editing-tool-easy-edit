/** How the active workspace is backed. */
export type WorkspaceStorageMode = "native" | "browser-fsa" | "browser-opfs";

/** A validated, selected workspace root. */
export interface WorkspaceInfo {
  /** Display name (usually the folder name). */
  name: string;
  /** Absolute path or browser-safe reference to the workspace root. */
  rootPath: string;
  /** Whether the canonical directory layout exists. */
  initialized: boolean;
  /**
   * Browser workspaces are never presented as native folders. The flag is kept
   * for the UI badge and for backwards compatibility.
   */
  preview?: boolean;
  mode?: WorkspaceStorageMode;
  persistent?: boolean;
}

export interface WorkspaceValidationResult {
  valid: boolean;
  path: string;
  exists: boolean;
  initialized: boolean;
  issues: string[];
}

/** Canonical directories created inside a workspace. */
export interface WorkspaceLayoutPaths {
  projects: string;
  imports: string;
  importsImages: string;
  importsVideos: string;
  importsAudio: string;
  exports: string;
  temporary: string;
  settings: string;
  thumbnails: string;
}

export interface WorkspaceService {
  /** Prompt the user to pick a workspace root (native directory picker on desktop). */
  selectWorkspace(): Promise<WorkspaceInfo | null>;
  /** Restore the last selected workspace, if any. */
  getLastWorkspace(): Promise<WorkspaceInfo | null>;
  /** Persist the last selected workspace path. */
  setLastWorkspace(path: string): Promise<void>;
  /** Forget the persisted workspace. */
  clearLastWorkspace(): Promise<void>;
  /** Validate existence and structure of a workspace path. */
  validateWorkspace(path: string): Promise<WorkspaceValidationResult>;
  /** Create the canonical layout under the given path. */
  initializeWorkspace(path: string): Promise<WorkspaceInfo>;
}
