"use client";

import { AlertTriangle, FolderSearch, Loader2, MonitorX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";

/**
 * First-launch and recovery UI for selecting a workspace.
 * The browser build cannot select a native directory, so it explains clearly
 * instead of simulating a desktop workspace.
 */
export function WorkspaceSelector() {
  const { service } = usePlatform();
  const { status, error, selectWorkspace, changeWorkspace } = useWorkspace();
  const canPick = service?.capabilities.nativeDirectoryPicker ?? false;
  const selecting = status === "selecting";

  const isUnavailable = status === "unavailable";
  const isError = status === "error";

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Card className="w-full max-w-lg animate-slide-up">
        <CardHeader className="items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            {canPick ? (
              <FolderSearch className="h-6 w-6" aria-hidden />
            ) : (
              <MonitorX className="h-6 w-6" aria-hidden />
            )}
          </div>
          <CardTitle>
            {isUnavailable
              ? "Workspace unavailable"
              : isError
                ? "Could not load workspace"
                : "Choose a workspace"}
          </CardTitle>
          <CardDescription>
            {canPick
              ? "Select a folder to store projects and imports, or keep using managed browser storage. Easy Editing keeps all data local."
              : "Easy Editing stores the workspace in this browser. Import local media from the editor; nothing is uploaded."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive-foreground"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
              <span className="text-foreground/90">{error}</span>
            </div>
          ) : null}

          {canPick ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button onClick={() => void selectWorkspace()} disabled={selecting} className="flex-1">
                {selecting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {isUnavailable ? "Choose another folder" : "Select workspace folder"}
              </Button>
              {isUnavailable ? (
                <Button variant="outline" onClick={() => void changeWorkspace()} disabled={selecting}>
                  Try again
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="rounded-md border border-border bg-surface-2 p-3 text-xs text-muted-foreground">
              This browser does not expose a folder picker. The managed browser workspace is used
              automatically.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
