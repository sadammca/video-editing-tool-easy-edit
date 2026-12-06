"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderInput, Search, ShieldAlert, Trash2 } from "lucide-react";

import { APP_CONFIG } from "@/config/app";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { RecoveryInspection } from "@/lib/projects";

import { ProjectCard } from "./project-card";
import {
  BackupManagerDialog,
  DeleteProjectDialog,
  DuplicateProjectDialog,
  RecoveryDialog,
  RenameProjectDialog,
} from "./project-dialogs";
import { useProjects } from "./projects-provider";
import type { StudioProject } from "./types";

export type ProjectSortMode =
  | "recently-opened"
  | "recently-modified"
  | "name-asc"
  | "name-desc"
  | "created";

export type ProjectSectionFilter = "all" | "recent" | "archived";

export function ProjectsGrid({
  projects,
  recoveries = [],
  onRename,
  onDuplicate,
  onDelete,
  onManageBackups,
}: {
  projects: StudioProject[];
  recoveries?: RecoveryInspection[];
  onRename?: (project: StudioProject) => void;
  onDuplicate?: (project: StudioProject) => void;
  onDelete?: (project: StudioProject) => void;
  onManageBackups?: (project: StudioProject) => void;
}) {
  const recoveryIds = new Set(
    recoveries
      .filter((item) => item.available)
      .map((item) => item.snapshot?.projectId)
      .filter(Boolean),
  );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {projects.map((project) => (
        <ProjectCard
          key={project.id}
          project={project}
          hasRecovery={recoveryIds.has(project.id)}
          onRename={onRename}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          onManageBackups={onManageBackups}
        />
      ))}
    </div>
  );
}

export function ManagedProjectsBrowser({
  defaultSection = "all",
  showOpenFile = true,
}: {
  defaultSection?: ProjectSectionFilter;
  showOpenFile?: boolean;
}) {
  const router = useRouter();
  const {
    projects,
    recentProjects,
    workspaceRecoveries,
    loading,
    importProjectFromFile,
    clearRecent,
  } = useProjects();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<ProjectSectionFilter>(defaultSection);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ProjectSortMode>(
    defaultSection === "recent" ? "recently-opened" : "recently-modified",
  );
  const [renameTarget, setRenameTarget] = useState<StudioProject | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<StudioProject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudioProject | null>(null);
  const [backupTarget, setBackupTarget] = useState<StudioProject | null>(null);
  const [recoveryTarget, setRecoveryTarget] = useState<RecoveryInspection | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const recentOrder = new Map(recentProjects.map((entry, idx) => [entry.projectId, idx]));

    const filtered = projects.filter((project) => {
      if (q && !project.name.toLowerCase().includes(q)) {
        return false;
      }
      const isArchived = project.status === "archived";
      if (section === "archived") return isArchived;
      if (section === "recent") {
        if (isArchived) return false;
        return recentProjects.length > 0 ? recentOrder.has(project.id) : true;
      }
      return !isArchived;
    });

    return [...filtered].sort((a, b) => {
      switch (sort) {
        case "recently-opened": {
          const aTime = a.lastOpenedAt ?? a.updatedAt;
          const bTime = b.lastOpenedAt ?? b.updatedAt;
          return bTime.localeCompare(aTime);
        }
        case "name-asc":
          return a.name.localeCompare(b.name);
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "created":
          return b.createdAt.localeCompare(a.createdAt);
        case "recently-modified":
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });
  }, [projects, recentProjects, query, section, sort]);

  const handleOpenProjectFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    try {
      const opened = await importProjectFromFile(file);
      router.push(APP_CONFIG.routes.editor(opened.id));
    } catch (cause) {
      setImportError(
        cause instanceof Error ? cause.message : "Could not open project file.",
      );
    }
  };

  return (
    <div className="space-y-4">
      {workspaceRecoveries.length > 0 ? (
        <div
          role="region"
          aria-label="Crash recovery alerts"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs"
        >
          <div className="flex items-center gap-2 text-warning">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden />
            <span>
              {workspaceRecoveries.length} crash recovery snapshot
              {workspaceRecoveries.length === 1 ? "" : "s"} detected for projects in this workspace.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRecoveryTarget(workspaceRecoveries[0] ?? null)}
          >
            Review recovery
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div
          className="scrollbar-thin -mx-1 flex items-center gap-1 overflow-x-auto overscroll-x-contain px-1 [-webkit-overflow-scrolling:touch]"
          role="tablist"
          aria-label="Project sections"
        >
          {(
            [
              { id: "recent", label: "Recent Projects" },
              { id: "all", label: "All Projects" },
              { id: "archived", label: "Archived" },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={section === tab.id}
              size="sm"
              variant={section === tab.id ? "default" : "ghost"}
              className="shrink-0 touch-target"
              onClick={() => setSection(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-text-muted"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search projects…"
              aria-label="Search projects"
              className="pl-8"
            />
          </div>

          <Select
            value={sort}
            onValueChange={(value) => setSort(value as ProjectSortMode)}
          >
            <SelectTrigger className="w-full touch-target sm:w-44" aria-label="Sort projects">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recently-opened">Recently opened</SelectItem>
              <SelectItem value="recently-modified">Recently modified</SelectItem>
              <SelectItem value="name-asc">Name A–Z</SelectItem>
              <SelectItem value="name-desc">Name Z–A</SelectItem>
              <SelectItem value="created">Created date</SelectItem>
            </SelectContent>
          </Select>

          {section === "recent" && recentProjects.length > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void clearRecent()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Clear recent
            </Button>
          ) : null}

          {showOpenFile ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                aria-label="Open project JSON file"
                onChange={(event) => {
                  void handleOpenProjectFile(event.target.files?.[0]);
                  event.currentTarget.value = "";
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <FolderInput className="h-3.5 w-3.5" aria-hidden />
                Open project file
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {importError ? (
        <p role="alert" className="rounded-md border border-error/40 bg-error/10 p-3 text-xs text-error">
          {importError}
        </p>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-60 animate-pulse rounded-lg border border-border bg-panel"
            />
          ))}
        </div>
      ) : visible.length > 0 ? (
        <ProjectsGrid
          projects={visible}
          recoveries={workspaceRecoveries}
          onRename={setRenameTarget}
          onDuplicate={setDuplicateTarget}
          onDelete={setDeleteTarget}
          onManageBackups={setBackupTarget}
        />
      ) : (
        <div className="rounded-lg border border-dashed border-border bg-panel p-8 text-center text-sm text-text-muted">
          {query.trim()
            ? `No projects match "${query.trim()}".`
            : section === "archived"
              ? "No archived projects."
              : "No projects in this view yet."}
        </div>
      )}

      <RenameProjectDialog
        project={renameTarget}
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
      />
      <DuplicateProjectDialog
        project={duplicateTarget}
        open={Boolean(duplicateTarget)}
        onOpenChange={(open) => {
          if (!open) setDuplicateTarget(null);
        }}
      />
      <DeleteProjectDialog
        project={deleteTarget}
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      />
      <BackupManagerDialog
        project={backupTarget}
        open={Boolean(backupTarget)}
        onOpenChange={(open) => {
          if (!open) setBackupTarget(null);
        }}
      />
      <RecoveryDialog
        inspection={recoveryTarget}
        open={Boolean(recoveryTarget)}
        onOpenChange={(open) => {
          if (!open) setRecoveryTarget(null);
        }}
        onRestored={(restored) => {
          router.push(APP_CONFIG.routes.editor(restored.id));
        }}
      />
    </div>
  );
}
