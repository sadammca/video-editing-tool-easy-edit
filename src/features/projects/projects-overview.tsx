"use client";

import { FolderPlus } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { WorkspaceSummary } from "@/features/workspace/workspace-summary";

import { EmptyProjects } from "./empty-projects";
import { useProjectCreation } from "./project-creation-provider";
import { ManagedProjectsBrowser } from "./projects-grid";
import { useProjects } from "./projects-provider";

export function ProjectsOverview() {
  const { projects, loading, error } = useProjects();
  const { openCreateProject } = useProjectCreation();

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Projects"
        description={
          loading
            ? "Loading projects from the local workspace…"
            : `${projects.length} project${projects.length === 1 ? "" : "s"} in this workspace`
        }
        actions={
          <Button onClick={openCreateProject}>
            <FolderPlus className="h-4 w-4" aria-hidden />
            New project
          </Button>
        }
      />
      <WorkspaceSummary />
      {error ? (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {error}
        </p>
      ) : null}
      {projects.length > 0 || loading ? (
        <ManagedProjectsBrowser defaultSection="all" />
      ) : (
        <EmptyProjects />
      )}
    </div>
  );
}
