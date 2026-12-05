"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { ProjectCreationDialog } from "./project-creation-dialog";
import { useProjects } from "./projects-provider";
import type { ProjectDraft } from "./types";

interface ProjectCreationContextValue {
  openCreateProject: () => void;
}

const ProjectCreationContext = createContext<ProjectCreationContextValue | null>(null);

/**
 * Mounts a single project creation dialog for the whole app and routes into the
 * editor after a project is created.
 */
export function ProjectCreationProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { createProject } = useProjects();
  const router = useRouter();

  const openCreateProject = useCallback(() => setOpen(true), []);

  const handleCreate = useCallback(
    async (draft: ProjectDraft) => {
      const project = await createProject(draft);
      setOpen(false);
      router.push(`/editor?project=${encodeURIComponent(project.id)}`);
    },
    [createProject, router],
  );

  const value = useMemo<ProjectCreationContextValue>(() => ({ openCreateProject }), [
    openCreateProject,
  ]);

  return (
    <ProjectCreationContext.Provider value={value}>
      {children}
      <ProjectCreationDialog open={open} onOpenChange={setOpen} onCreate={handleCreate} />
    </ProjectCreationContext.Provider>
  );
}

export function useProjectCreation(): ProjectCreationContextValue {
  const context = useContext(ProjectCreationContext);
  if (!context) {
    throw new Error("useProjectCreation must be used within a <ProjectCreationProvider>.");
  }
  return context;
}
