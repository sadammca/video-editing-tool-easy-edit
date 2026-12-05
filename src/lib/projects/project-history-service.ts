import { timelineDurationMs } from "@/lib/composition/timeline";
import { createId } from "@/lib/utilities/id";
import {
  buildProjectDirectories,
  recentProjectsFilePath,
} from "@/lib/workspace/workspace-layout";
import type {
  ExportHistoryEntry,
  FileService,
  ProjectActivityLogEntry,
  ProjectConfig,
  ProjectSummary,
  RecentProjectEntry,
  WorkspaceLayoutPaths,
} from "@/types";

const MAX_RECENT_PROJECTS = 12;
const MAX_ACTIVITY_ENTRIES = 100;
const MAX_EXPORT_HISTORY = 100;

export function buildProjectSummary(
  project: ProjectConfig,
  location?: string,
): ProjectSummary {
  return {
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    lastOpenedAt: project.lastOpenedAt ?? project.updatedAt,
    durationMs: project.composition ? timelineDurationMs(project.composition) : 0,
    mediaCount: project.mediaItems?.length ?? project.media.length,
    status: project.status ?? "active",
    width: project.settings.width,
    height: project.settings.height,
    fps: project.settings.fps,
    aspectRatio: project.studio?.aspectRatio ?? "16:9",
    resolution: project.studio?.resolution ?? "1080p",
    thumbnailPath: project.thumbnailPath ?? null,
    location: location ?? project.location,
    schemaVersion: project.schemaVersion,
    appVersion: project.appVersion,
  };
}

async function readJsonArray<T>(fs: FileService, path: string): Promise<T[]> {
  try {
    if (!(await fs.exists(path))) {
      return [];
    }
    const parsed = JSON.parse(await fs.readTextFile(path)) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export async function appendProjectActivity(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
  type: ProjectActivityLogEntry["type"],
  summary: string,
): Promise<ProjectActivityLogEntry> {
  const dirs = buildProjectDirectories(layout, projectId);
  await fs.ensureDirectory(dirs.logsDir);
  const existing = await readJsonArray<ProjectActivityLogEntry>(fs, dirs.activityLogFile);
  const entry: ProjectActivityLogEntry = {
    id: createId("log"),
    timestamp: new Date().toISOString(),
    type,
    summary,
  };
  const next = [entry, ...existing].slice(0, MAX_ACTIVITY_ENTRIES);
  await fs.writeTextFile(dirs.activityLogFile, JSON.stringify(next, null, 2));
  return entry;
}

export async function listProjectActivity(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<ProjectActivityLogEntry[]> {
  const dirs = buildProjectDirectories(layout, projectId);
  return readJsonArray<ProjectActivityLogEntry>(fs, dirs.activityLogFile);
}

export async function listExportHistory(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<ExportHistoryEntry[]> {
  const dirs = buildProjectDirectories(layout, projectId);
  return readJsonArray<ExportHistoryEntry>(fs, dirs.exportHistoryFile);
}

export async function recordExportHistory(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  entry: Omit<ExportHistoryEntry, "id" | "exportedAt"> & {
    id?: string;
    exportedAt?: string;
  },
): Promise<ExportHistoryEntry> {
  const dirs = buildProjectDirectories(layout, entry.projectId);
  await fs.ensureDirectory(dirs.exportsDir);
  const existing = await listExportHistory(fs, layout, entry.projectId);
  const record: ExportHistoryEntry = {
    ...entry,
    id: entry.id ?? createId("exp"),
    exportedAt: entry.exportedAt ?? new Date().toISOString(),
  };
  const next = [record, ...existing.filter((item) => item.id !== record.id)].slice(
    0,
    MAX_EXPORT_HISTORY,
  );
  await fs.writeTextFile(dirs.exportHistoryFile, JSON.stringify(next, null, 2));
  await appendProjectActivity(
    fs,
    layout,
    entry.projectId,
    "exported",
    `Export ${record.filename} (${record.status}).`,
  );
  return record;
}

export async function listRecentProjects(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
): Promise<RecentProjectEntry[]> {
  const path = recentProjectsFilePath(layout);
  const items = await readJsonArray<RecentProjectEntry>(fs, path);
  const valid: RecentProjectEntry[] = [];
  for (const item of items) {
    if (!item || typeof item.projectId !== "string") continue;
    const dirs = buildProjectDirectories(layout, item.projectId);
    if (await fs.exists(dirs.projectFile)) {
      valid.push(item);
    }
  }
  return valid;
}

export async function trackRecentProject(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  entry: RecentProjectEntry,
): Promise<RecentProjectEntry[]> {
  await fs.ensureDirectory(layout.settings);
  const current = await listRecentProjects(fs, layout);
  const next = [
    entry,
    ...current.filter((item) => item.projectId !== entry.projectId),
  ].slice(0, MAX_RECENT_PROJECTS);
  await fs.writeTextFile(recentProjectsFilePath(layout), JSON.stringify(next, null, 2));
  return next;
}

export async function removeRecentProject(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<void> {
  const current = await listRecentProjects(fs, layout);
  const next = current.filter((item) => item.projectId !== projectId);
  await fs.ensureDirectory(layout.settings);
  await fs.writeTextFile(recentProjectsFilePath(layout), JSON.stringify(next, null, 2));
}

export async function clearRecentProjects(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
): Promise<void> {
  await fs.ensureDirectory(layout.settings);
  await fs.writeTextFile(recentProjectsFilePath(layout), "[]");
}
