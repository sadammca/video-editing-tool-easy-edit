"use client";

import Link from "next/link";
import { FolderPlus, Settings2 } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { WorkspaceSummary } from "@/features/workspace/workspace-summary";
import { useWorkspace } from "@/hooks/use-workspace";

import { EmptyProjects } from "./empty-projects";
import { useProjectCreation } from "./project-creation-provider";
import { ManagedProjectsBrowser } from "./projects-grid";
import { useProjects } from "./projects-provider";

export function DashboardOverview() {
  const { projects, error } = useProjects();
  const { workspace } = useWorkspace();
  const { openCreateProject } = useProjectCreation();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Welcome to Easy Editing"
        description={
          workspace
            ? `Local workspace: ${workspace.name}`
            : "A local-first workspace for assembling and exporting video projects."
        }
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/settings">
                <Settings2 className="h-4 w-4" aria-hidden />
                Settings
              </Link>
            </Button>
            <Button onClick={openCreateProject}>
              <FolderPlus className="h-4 w-4" aria-hidden />
              Create project
            </Button>
          </>
        }
      />

      <WorkspaceSummary />

      {error ? (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {error}
        </p>
      ) : null}

      <section aria-labelledby="recent-projects-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="recent-projects-heading" className="text-base font-semibold tracking-tight">
            Recent projects
          </h2>
          <Link href="/projects" className="text-xs text-primary hover:underline">
            View all
          </Link>
        </div>
        {projects.length > 0 ? (
          <ManagedProjectsBrowser defaultSection="recent" />
        ) : (
          <EmptyProjects />
        )}
      </section>
    </div>
  );
}
