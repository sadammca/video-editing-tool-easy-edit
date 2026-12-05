"use client";

import { FolderPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useProjectCreation } from "./project-creation-provider";

export function EmptyProjects() {
  const { openCreateProject } = useProjectCreation();

  return (
    <Card>
      <CardHeader className="items-center text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-text-muted">
          <FolderPlus className="h-6 w-6" aria-hidden />
        </div>
        <CardTitle>No projects yet</CardTitle>
        <CardDescription>
          Create your first project to start assembling video, images, text and audio on a local
          timeline.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex justify-center">
        <Button onClick={openCreateProject}>
          <FolderPlus className="h-4 w-4" aria-hidden />
          Create project
        </Button>
      </CardContent>
    </Card>
  );
}
