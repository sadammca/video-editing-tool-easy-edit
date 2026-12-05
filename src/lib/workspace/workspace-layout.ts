import { WORKSPACE_LAYOUT } from "@/config/app";
import { assertSafeRelativePath, joinWorkspacePath } from "@/lib/utilities/path";
import type {
  MediaKind,
  WorkspaceInfo,
  WorkspaceLayoutPaths,
  WorkspaceStorageMode,
} from "@/types";

export interface WorkspaceLayoutFs {
  ensureDirectory(path: string): Promise<void>;
  directoryExists(path: string): Promise<boolean>;
}

export interface WorkspaceLayoutInspection {
  initialized: boolean;
  missing: string[];
}

export interface ProjectDirectoryPaths {
  root: string;
  projectFile: string;
  metadataFile: string;
  thumbnailFile: string;
  backupsDir: string;
  backupIndexFile: string;
  recoveryDir: string;
  recoverySnapshotFile: string;
  cacheDir: string;
  exportsDir: string;
  exportHistoryFile: string;
  logsDir: string;
  activityLogFile: string;
}

const REQUIRED_LAYOUT_DIRECTORIES = [
  WORKSPACE_LAYOUT.projects,
  WORKSPACE_LAYOUT.importsImages,
  WORKSPACE_LAYOUT.importsVideos,
  WORKSPACE_LAYOUT.importsAudio,
  WORKSPACE_LAYOUT.exports,
  WORKSPACE_LAYOUT.temporary,
  WORKSPACE_LAYOUT.thumbnails,
] as const;

export function buildWorkspaceLayout(rootPath: string): WorkspaceLayoutPaths {
  return {
    projects: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.projects),
    imports: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.imports),
    importsImages: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.importsImages),
    importsVideos: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.importsVideos),
    importsAudio: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.importsAudio),
    exports: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.exports),
    temporary: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.temporary),
    settings: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.settings),
    thumbnails: joinWorkspacePath(rootPath, WORKSPACE_LAYOUT.thumbnails),
  };
}

export async function initializeWorkspaceLayout(
  fs: WorkspaceLayoutFs,
  layout: WorkspaceLayoutPaths,
): Promise<void> {
  const directories = [
    layout.projects,
    layout.imports,
    layout.importsImages,
    layout.importsVideos,
    layout.importsAudio,
    layout.exports,
    layout.temporary,
    layout.settings,
    layout.thumbnails,
  ];
  for (const directory of directories) {
    await fs.ensureDirectory(directory);
  }
}

export async function inspectWorkspaceLayout(
  fs: WorkspaceLayoutFs,
  rootPath: string,
): Promise<WorkspaceLayoutInspection> {
  const missing: string[] = [];
  for (const relative of REQUIRED_LAYOUT_DIRECTORIES) {
    const path = joinWorkspacePath(rootPath, relative);
    if (!(await fs.directoryExists(path))) {
      missing.push(relative);
    }
  }
  return { initialized: missing.length === 0, missing };
}

export function mediaKindFolder(kind: MediaKind): string {
  switch (kind) {
    case "image":
      return WORKSPACE_LAYOUT.importsImages;
    case "video":
      return WORKSPACE_LAYOUT.importsVideos;
    case "audio":
      return WORKSPACE_LAYOUT.importsAudio;
  }
}

export function managedMediaPath(
  layout: WorkspaceLayoutPaths,
  kind: MediaKind,
  mediaId: string,
  extension: string,
): string {
  const safeId = assertSafeRelativePath(mediaId);
  const safeExtension = assertSafeRelativePath(extension);
  const relativeFolder =
    kind === "image" ? WORKSPACE_LAYOUT.importsImages
    : kind === "video" ? WORKSPACE_LAYOUT.importsVideos
    : WORKSPACE_LAYOUT.importsAudio;
  const root = layout.projects.replace(/\/Projects$/, "");
  return joinWorkspacePath(root, `${relativeFolder}/${safeId}.${safeExtension}`);
}

export function thumbnailPathFor(
  layout: WorkspaceLayoutPaths,
  mediaId: string,
  lastModifiedMs: number,
  sizeBytes: number,
): string {
  const safeId = assertSafeRelativePath(mediaId);
  const key = `${safeId}-${Math.trunc(lastModifiedMs)}-${Math.trunc(sizeBytes)}.jpg`;
  return `${layout.thumbnails}/${key}`;
}

export function temporaryImportPath(
  layout: WorkspaceLayoutPaths,
  mediaId: string,
  extension: string,
): string {
  const safeId = assertSafeRelativePath(mediaId);
  const safeExtension = assertSafeRelativePath(extension);
  return `${layout.temporary}/import-${safeId}.${safeExtension}`;
}

export function projectDirectory(layout: WorkspaceLayoutPaths, projectId: string): string {
  return `${layout.projects}/${assertSafeRelativePath(projectId)}`;
}

export function projectFilePath(layout: WorkspaceLayoutPaths, projectId: string): string {
  return `${projectDirectory(layout, projectId)}/project.json`;
}

export function buildProjectDirectories(
  layout: WorkspaceLayoutPaths,
  projectId: string,
): ProjectDirectoryPaths {
  const root = projectDirectory(layout, projectId);
  return {
    root,
    projectFile: `${root}/project.json`,
    metadataFile: `${root}/metadata.json`,
    thumbnailFile: `${root}/thumbnail.jpg`,
    backupsDir: `${root}/backups`,
    backupIndexFile: `${root}/backups/index.json`,
    recoveryDir: `${root}/recovery`,
    recoverySnapshotFile: `${root}/recovery/snapshot.json`,
    cacheDir: `${root}/cache`,
    exportsDir: `${root}/exports`,
    exportHistoryFile: `${root}/exports/history.json`,
    logsDir: `${root}/logs`,
    activityLogFile: `${root}/logs/activity.json`,
  };
}

export function recentProjectsFilePath(layout: WorkspaceLayoutPaths): string {
  return `${layout.settings}/recent-projects.json`;
}

export async function ensureProjectDirectoryStructure(
  fs: Pick<WorkspaceLayoutFs, "ensureDirectory">,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<ProjectDirectoryPaths> {
  const paths = buildProjectDirectories(layout, projectId);
  const directories = [
    paths.root,
    paths.backupsDir,
    paths.recoveryDir,
    paths.cacheDir,
    paths.exportsDir,
    paths.logsDir,
  ];
  for (const dir of directories) {
    await fs.ensureDirectory(dir);
  }
  return paths;
}

export function browserWorkspaceInfo(
  name: string,
  rootPath: string,
  mode: WorkspaceStorageMode,
  initialized: boolean,
): WorkspaceInfo {
  return {
    name,
    rootPath,
    initialized,
    preview: mode !== "native",
    mode,
    persistent: true,
  };
}
