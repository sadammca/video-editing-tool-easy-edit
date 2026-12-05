"use client";

import Link from "next/link";
import { CheckCircle2, FolderTree, RotateCcw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";

export function WorkspaceSummary() {
  const { service } = usePlatform();
  const { workspace, status, changeWorkspace, refresh } = useWorkspace();
  const canChange = service?.capabilities.nativeDirectoryPicker ?? false;

  if (!workspace || status !== "ready") {
    return null;
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-primary" aria-hidden />
            {workspace.name}
            {workspace.preview ? (
              <Badge variant="secondary">
                {workspace.mode === "browser-fsa" ? "Browser folder" : "Browser storage"}
              </Badge>
            ) : null}
          </CardTitle>
          <CardDescription className="break-all font-mono text-xs">
            {workspace.rootPath}
          </CardDescription>
        </div>
        <Badge variant="success">
          <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden />
          Ready
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void refresh()}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          Revalidate
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void changeWorkspace()}
          disabled={!canChange}
          title={canChange ? undefined : "Requires the desktop application"}
        >
          Change workspace
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/settings">Workspace settings</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
