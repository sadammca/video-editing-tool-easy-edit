/**
 * Centralized application configuration.
 * Values that are shared across the web and desktop builds live here.
 */

export const APP_CONFIG = {
  name: "Easy Editing",
  shortName: "VideoStudio",
  description: "Local-first video editing workspace",
  version: "0.2.0",
  /**
   * Folder created inside browser-managed storage for the fallback workspace.
   * Native workspaces use the selected directory directly.
   */
  workspaceRootFolder: "VideoStudio",
  routes: {
    home: "/",
    dashboard: "/dashboard",
    projects: "/projects",
    editor: (id: string) => `/editor?project=${encodeURIComponent(id)}`,
    settings: "/settings",
    help: "/help",
  },
} as const;

/**
 * Canonical workspace sub-directory layout.
 * Kept framework-agnostic so both adapters create identical structures.
 */
export const WORKSPACE_LAYOUT = {
  projects: "Projects",
  imports: "Imports",
  importsImages: "Imports/Images",
  importsVideos: "Imports/Videos",
  importsAudio: "Imports/Audio",
  exports: "Exports",
  temporary: "Temporary",
  settings: "Workspace-Settings",
  thumbnails: "Workspace-Settings/Thumbnails",
} as const;

export const REQUIRED_WORKSPACE_DIRECTORIES: readonly string[] = [
  WORKSPACE_LAYOUT.projects,
  WORKSPACE_LAYOUT.imports,
  WORKSPACE_LAYOUT.importsImages,
  WORKSPACE_LAYOUT.importsVideos,
  WORKSPACE_LAYOUT.importsAudio,
  WORKSPACE_LAYOUT.exports,
  WORKSPACE_LAYOUT.temporary,
  WORKSPACE_LAYOUT.settings,
  WORKSPACE_LAYOUT.thumbnails,
];
