"use client";

import { HardDrive, Monitor, Globe } from "lucide-react";

import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import { Badge } from "@/components/ui/badge";

export function Topbar({ title }: { title: string }) {
  const { service } = usePlatform();
  const { status, workspace } = useWorkspace();
  const isDesktop = service?.info.isDesktop ?? false;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface-1/60 px-6 backdrop-blur">
      <h1 className="text-sm font-semibold tracking-tight">{title}</h1>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <HardDrive className="h-3.5 w-3.5" aria-hidden />
          <span className="max-w-[22rem] truncate" title={workspace?.rootPath ?? undefined}>
            {status === "ready" && workspace ? workspace.rootPath : "No workspace selected"}
          </span>
        </div>
        {workspace?.preview ? <Badge variant="warning">Preview</Badge> : null}
        <Badge variant={isDesktop ? "success" : "secondary"}>
          {isDesktop ? (
            <Monitor className="mr-1 h-3 w-3" aria-hidden />
          ) : (
            <Globe className="mr-1 h-3 w-3" aria-hidden />
          )}
          {isDesktop ? "Desktop" : "Web"}
        </Badge>
      </div>
    </header>
  );
}
