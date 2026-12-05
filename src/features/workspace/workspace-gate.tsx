"use client";

import { Loader2 } from "lucide-react";

import { useWorkspace } from "@/hooks/use-workspace";

import { WorkspaceSelector } from "./workspace-selector";

/**
 * Blocks feature content until a validated workspace is available.
 * Loading and selection are owned by the WorkspaceProvider.
 */
export function WorkspaceGate({ children }: { children: React.ReactNode }) {
  const { status } = useWorkspace();

  if (status === "ready") {
    return <>{children}</>;
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Preparing workspace…
      </div>
    );
  }

  return <WorkspaceSelector />;
}
