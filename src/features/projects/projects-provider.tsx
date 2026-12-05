"use client";
/* eslint-disable react-hooks/set-state-in-effect -- the project index is hydrated
 * from the active local workspace after mount. */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { usePlatform } from "@/components/providers/platform-context";
import { useWorkspace } from "@/components/providers/workspace-context";
import {
  clearRecentProjects,
  createProjectBackup,
  dismissRecoverySnapshot,
  listExportHistory,
  listProjectActivity,
  listProjectBackups,
  listRecentProjects,
  listWorkspaceRecoveries,
  ProjectService,
  type ProjectSettingsUpdate,
  recordExportHistory,
  type RecoveryInspection,
  restoreProjectBackup,
  restoreRecoverySnapshot,
  saveProjectSafe,
  saveRecoverySnapshot,
  validateProjectConfig,
} from "@/lib/projects";
import { createId } from "@/lib/utilities/id";
import { buildWorkspaceLayout } from "@/lib/workspace/workspace-layout";
import type {
  BackupReason,
  ExportHistoryEntry,
  ProjectActivityLogEntry,
  ProjectBackupEntry,
  ProjectConfig,
  ProjectRecoverySnapshot,
  RecentProjectEntry,
} from "@/types";

import {
  configToStudioProject,
  studioProjectToConfig,
  summaryToStudioProject,
} from "./project-mapping";
import type { ProjectDraft, StudioProject } from "./types";

export interface OpenProjectResult {
  project: StudioProject;
  migrated: boolean;
  recovery: RecoveryInspection;
}

interface ProjectsContextValue {
  projects: StudioProject[];
  recentProjects: RecentProjectEntry[];
  workspaceRecoveries: RecoveryInspection[];
  loading: boolean;
  error: string | null;
  isHydrated: (id: string) => boolean;
  hasProjectWithName: (name: string, excludeId?: string) => boolean;
  createProject: (draft: ProjectDraft) => Promise<StudioProject>;
  openProject: (id: string) => Promise<OpenProjectResult>;
  importProjectFromFile: (file: File) => Promise<StudioProject>;
  getProject: (id: string) => StudioProject | undefined;
  saveProject: (
    project: StudioProject,
    options?: { reason?: "saved" | "autosaved"; note?: string },
  ) => Promise<StudioProject>;
  renameProject: (id: string, newName: string) => Promise<StudioProject>;
  duplicateProject: (id: string, newName?: string) => Promise<StudioProject>;
  archiveProject: (id: string) => Promise<StudioProject>;
  restoreArchivedProject: (id: string) => Promise<StudioProject>;
  removeProject: (id: string) => Promise<void>;
  updateSettings: (id: string, update: ProjectSettingsUpdate) => Promise<StudioProject>;
  clearRecent: () => Promise<void>;
  listBackups: (id: string) => Promise<ProjectBackupEntry[]>;
  createBackup: (
    id: string,
    description: string,
    reason?: BackupReason,
    force?: boolean,
  ) => Promise<{ created: boolean; entry: ProjectBackupEntry }>;
  restoreBackup: (id: string, backupId: string) => Promise<StudioProject>;
  saveRecovery: (
    project: StudioProject,
    reason?: ProjectRecoverySnapshot["reason"],
  ) => Promise<void>;
  restoreRecovery: (id: string) => Promise<StudioProject>;
  dismissRecovery: (id: string) => Promise<void>;
  listExports: (id: string) => Promise<ExportHistoryEntry[]>;
  recordExport: (
    entry: Omit<ExportHistoryEntry, "id" | "exportedAt">,
  ) => Promise<ExportHistoryEntry>;
  listActivity: (id: string) => Promise<ProjectActivityLogEntry[]>;
  refresh: () => Promise<void>;
}

const ProjectsContext = createContext<ProjectsContextValue | null>(null);

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : "Unable to load projects.";
}

/** Loads and persists projects in the active local workspace using safe atomic services. */
export function ProjectsProvider({ children }: { children: React.ReactNode }) {
  const { service } = usePlatform();
  const { workspace, status: workspaceStatus } = useWorkspace();
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [hydratedIds, setHydratedIds] = useState<string[]>([]);
  const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>([]);
  const [workspaceRecoveries, setWorkspaceRecoveries] = useState<RecoveryInspection[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const layout = useMemo(
    () => (workspace ? buildWorkspaceLayout(workspace.rootPath) : null),
    [workspace],
  );

  const projectService = useMemo(
    () => (service && layout ? new ProjectService(service.files, layout) : null),
    [service, layout],
  );

  const upsertProject = useCallback((project: StudioProject, markHydrated = true) => {
    setProjects((prev) => {
      const exists = prev.some((item) => item.id === project.id);
      return exists
        ? prev.map((item) => (item.id === project.id ? project : item))
        : [project, ...prev];
    });
    if (markHydrated) {
      setHydratedIds((prev) => (prev.includes(project.id) ? prev : [...prev, project.id]));
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!service || !layout || workspaceStatus !== "ready" || !workspace) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const summaries = await service.projects.list();
      setProjects((prev) => {
        const hydratedSet = new Set(hydratedIds);
        const existingMap = new Map(prev.map((item) => [item.id, item]));
        return summaries.map((summary) => {
          const hydrated = hydratedSet.has(summary.id)
            ? existingMap.get(summary.id)
            : undefined;
          return hydrated ?? summaryToStudioProject(summary);
        });
      });

      const [recent, recoveries] = await Promise.all([
        listRecentProjects(service.files, layout).catch(() => []),
        listWorkspaceRecoveries(service.files, layout).catch(() => []),
      ]);
      setRecentProjects(recent);
      setWorkspaceRecoveries(recoveries);
    } catch (cause) {
      setError(errorMessage(cause));
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, [service, layout, workspaceStatus, workspace, hydratedIds]);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run on workspace change
  }, [service, workspace?.rootPath, workspaceStatus]);

  const isHydrated = useCallback(
    (id: string) => hydratedIds.includes(id),
    [hydratedIds],
  );

  const hasProjectWithName = useCallback(
    (name: string, excludeId?: string) => {
      const normalized = name.trim().toLowerCase();
      if (!normalized) return false;
      return projects.some(
        (item) =>
          item.id !== excludeId && item.name.trim().toLowerCase() === normalized,
      );
    },
    [projects],
  );

  const createProject = useCallback(
    async (draft: ProjectDraft): Promise<StudioProject> => {
      if (!service || !layout || !projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      const thumbnailBytes = draft.thumbnailFile
        ? new Uint8Array(await draft.thumbnailFile.arrayBuffer())
        : null;
      const config = await projectService.createProject(draft, {
        thumbnailBytes,
      });
      const created = configToStudioProject(config);
      upsertProject(created, true);
      setRecentProjects(await listRecentProjects(service.files, layout).catch(() => []));
      return created;
    },
    [service, layout, projectService, upsertProject],
  );

  const openProject = useCallback(
    async (id: string): Promise<OpenProjectResult> => {
      if (!service || !layout || !projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      const outcome = await projectService.openProject(id);
      const studio = configToStudioProject(outcome.project);
      upsertProject(studio, true);
      setRecentProjects(await listRecentProjects(service.files, layout).catch(() => []));
      return {
        project: studio,
        migrated: outcome.migrated,
        recovery: outcome.recovery,
      };
    },
    [service, layout, projectService, upsertProject],
  );

  const importProjectFromFile = useCallback(
    async (file: File): Promise<StudioProject> => {
      if (!service || !layout || !projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error(`"${file.name}" does not contain valid project JSON.`);
      }
      const report = validateProjectConfig(parsed);
      if (!report.valid) {
        throw new Error(report.errors.join(" "));
      }
      const source = parsed as ProjectConfig;
      const existing = projects.find((item) => item.id === source.id);
      const targetId = existing ? createId("prj") : source.id;
      const importedConfig: ProjectConfig = {
        ...source,
        id: targetId,
        name: existing ? `${source.name} (Imported)` : source.name,
        updatedAt: new Date().toISOString(),
        lastOpenedAt: new Date().toISOString(),
        status: "active",
        composition: source.composition
          ? {
              ...source.composition,
              projectId: targetId,
              projectName: existing ? `${source.name} (Imported)` : source.name,
            }
          : undefined,
      };
      const saved = await saveProjectSafe(service.files, layout, importedConfig, {
        reason: "saved",
        note: `Opened project from "${file.name}".`,
      });
      const studio = configToStudioProject(saved.project);
      upsertProject(studio, true);
      return studio;
    },
    [service, layout, projectService, projects, upsertProject],
  );

  const saveProject = useCallback(
    async (
      project: StudioProject,
      options?: { reason?: "saved" | "autosaved"; note?: string },
    ): Promise<StudioProject> => {
      if (!service || !layout) {
        throw new Error("The local workspace is not ready yet.");
      }
      const existing = await service.projects.read(project.id).catch(() => undefined);
      const next: StudioProject = {
        ...project,
        updatedAt: new Date().toISOString(),
      };
      const config = studioProjectToConfig(next, existing);
      const result = await saveProjectSafe(service.files, layout, config, {
        reason: options?.reason ?? "saved",
        note: options?.note,
      });
      const savedStudio = configToStudioProject(result.project);
      upsertProject(savedStudio, true);
      return savedStudio;
    },
    [service, layout, upsertProject],
  );

  const renameProject = useCallback(
    async (id: string, newName: string): Promise<StudioProject> => {
      if (!service || !layout || !projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      const config = await projectService.renameProject(id, newName);
      const studio = configToStudioProject(config);
      upsertProject(studio, true);
      setRecentProjects(await listRecentProjects(service.files, layout).catch(() => []));
      return studio;
    },
    [service, layout, projectService, upsertProject],
  );

  const duplicateProject = useCallback(
    async (id: string, newName?: string): Promise<StudioProject> => {
      if (!projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      const config = await projectService.duplicateProject(id, newName);
      const studio = configToStudioProject(config);
      upsertProject(studio, true);
      return studio;
    },
    [projectService, upsertProject],
  );

  const archiveProject = useCallback(
    async (id: string): Promise<StudioProject> => {
      if (!projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      const config = await projectService.setProjectStatus(id, "archived");
      const studio = configToStudioProject(config);
      upsertProject(studio, true);
      return studio;
    },
    [projectService, upsertProject],
  );

  const restoreArchivedProject = useCallback(
    async (id: string): Promise<StudioProject> => {
      if (!projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      const config = await projectService.setProjectStatus(id, "active");
      const studio = configToStudioProject(config);
      upsertProject(studio, true);
      return studio;
    },
    [projectService, upsertProject],
  );

  const removeProject = useCallback(
    async (id: string) => {
      if (!service || !layout || !projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      await projectService.deleteProjectSafely(id);
      setProjects((prev) => prev.filter((project) => project.id !== id));
      setHydratedIds((prev) => prev.filter((item) => item !== id));
      setRecentProjects((prev) => prev.filter((item) => item.projectId !== id));
      setWorkspaceRecoveries((prev) =>
        prev.filter((item) => item.snapshot?.projectId !== id),
      );
    },
    [service, layout, projectService],
  );

  const updateSettings = useCallback(
    async (id: string, update: ProjectSettingsUpdate): Promise<StudioProject> => {
      if (!projectService) {
        throw new Error("The local workspace is not ready yet.");
      }
      const config = await projectService.updateProjectSettings(id, update);
      const studio = configToStudioProject(config);
      upsertProject(studio, true);
      return studio;
    },
    [projectService, upsertProject],
  );

  const clearRecent = useCallback(async () => {
    if (!service || !layout) return;
    await clearRecentProjects(service.files, layout);
    setRecentProjects([]);
  }, [service, layout]);

  const listBackups = useCallback(
    async (id: string) => {
      if (!service || !layout) return [];
      return listProjectBackups(service.files, layout, id);
    },
    [service, layout],
  );

  const createBackup = useCallback(
    async (
      id: string,
      description: string,
      reason: BackupReason = "manual",
      force = false,
    ) => {
      if (!service || !layout) {
        throw new Error("The local workspace is not ready yet.");
      }
      const current = await service.projects.read(id);
      return createProjectBackup(service.files, layout, current, {
        description,
        reason,
        force,
      });
    },
    [service, layout],
  );

  const restoreBackup = useCallback(
    async (id: string, backupId: string): Promise<StudioProject> => {
      if (!service || !layout) {
        throw new Error("The local workspace is not ready yet.");
      }
      const restored = await restoreProjectBackup(service.files, layout, id, backupId);
      const studio = configToStudioProject(restored);
      upsertProject(studio, true);
      return studio;
    },
    [service, layout, upsertProject],
  );

  const saveRecovery = useCallback(
    async (
      project: StudioProject,
      reason: ProjectRecoverySnapshot["reason"] = "editing",
    ) => {
      if (!service || !layout) return;
      await saveRecoverySnapshot(
        service.files,
        layout,
        studioProjectToConfig(project),
        reason,
      );
    },
    [service, layout],
  );

  const restoreRecovery = useCallback(
    async (id: string): Promise<StudioProject> => {
      if (!service || !layout) {
        throw new Error("The local workspace is not ready yet.");
      }
      const restored = await restoreRecoverySnapshot(service.files, layout, id);
      const studio = configToStudioProject(restored);
      upsertProject(studio, true);
      setWorkspaceRecoveries(
        await listWorkspaceRecoveries(service.files, layout).catch(() => []),
      );
      return studio;
    },
    [service, layout, upsertProject],
  );

  const dismissRecovery = useCallback(
    async (id: string) => {
      if (!service || !layout) return;
      await dismissRecoverySnapshot(service.files, layout, id);
      setWorkspaceRecoveries(
        await listWorkspaceRecoveries(service.files, layout).catch(() => []),
      );
    },
    [service, layout],
  );

  const listExports = useCallback(
    async (id: string) => {
      if (!service || !layout) return [];
      return listExportHistory(service.files, layout, id);
    },
    [service, layout],
  );

  const recordExport = useCallback(
    async (entry: Omit<ExportHistoryEntry, "id" | "exportedAt">) => {
      if (!service || !layout) {
        throw new Error("Workspace unavailable.");
      }
      return recordExportHistory(service.files, layout, entry);
    },
    [service, layout],
  );

  const listActivity = useCallback(
    async (id: string) => {
      if (!service || !layout) return [];
      return listProjectActivity(service.files, layout, id);
    },
    [service, layout],
  );

  const getProject = useCallback(
    (id: string) => projects.find((project) => project.id === id),
    [projects],
  );

  const value = useMemo<ProjectsContextValue>(
    () => ({
      projects,
      recentProjects,
      workspaceRecoveries,
      loading,
      error,
      isHydrated,
      hasProjectWithName,
      createProject,
      openProject,
      importProjectFromFile,
      getProject,
      saveProject,
      renameProject,
      duplicateProject,
      archiveProject,
      restoreArchivedProject,
      removeProject,
      updateSettings,
      clearRecent,
      listBackups,
      createBackup,
      restoreBackup,
      saveRecovery,
      restoreRecovery,
      dismissRecovery,
      listExports,
      recordExport,
      listActivity,
      refresh,
    }),
    [
      projects,
      recentProjects,
      workspaceRecoveries,
      loading,
      error,
      isHydrated,
      hasProjectWithName,
      createProject,
      openProject,
      importProjectFromFile,
      getProject,
      saveProject,
      renameProject,
      duplicateProject,
      archiveProject,
      restoreArchivedProject,
      removeProject,
      updateSettings,
      clearRecent,
      listBackups,
      createBackup,
      restoreBackup,
      saveRecovery,
      restoreRecovery,
      dismissRecovery,
      listExports,
      recordExport,
      listActivity,
      refresh,
    ],
  );

  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>;
}

export function useOptionalProjects(): ProjectsContextValue | null {
  return useContext(ProjectsContext);
}

export function useProjects(): ProjectsContextValue {
  const context = useContext(ProjectsContext);
  if (!context) {
    throw new Error("useProjects must be used within a <ProjectsProvider>.");
  }
  return context;
}
