"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  Copy,
  Film,
  History,
  MoreVertical,
  Pencil,
  Play,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePlatform } from "@/hooks/use-platform";
import { formatProjectDate, formatTimecode } from "@/lib/utilities/format";

import { ASPECT_RATIO_OPTIONS } from "./options";
import { useProjects } from "./projects-provider";
import type { StudioProject } from "./types";

function aspectRatioValue(project: StudioProject): number {
  return ASPECT_RATIO_OPTIONS.find((option) => option.id === project.aspectRatio)?.ratio ?? 16 / 9;
}

export function ProjectCard({
  project,
  hasRecovery,
  onRename,
  onDuplicate,
  onDelete,
  onManageBackups,
}: {
  project: StudioProject;
  hasRecovery?: boolean;
  onRename?: (project: StudioProject) => void;
  onDuplicate?: (project: StudioProject) => void;
  onDelete?: (project: StudioProject) => void;
  onManageBackups?: (project: StudioProject) => void;
}) {
  const { service } = usePlatform();
  const { archiveProject, restoreArchivedProject } = useProjects();
  const ratio = aspectRatioValue(project);
  const [loadedThumb, setLoadedThumb] = useState<{ path: string; url: string } | null>(null);
  const archived = project.status === "archived";
  const thumbnailUrl =
    project.thumbnailPath && loadedThumb?.path === project.thumbnailPath
      ? loadedThumb.url
      : null;

  useEffect(() => {
    const path = project.thumbnailPath;
    if (!service || !path) {
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    void service.files
      .readBinaryFile(path)
      .then((bytes) => {
        if (!active || bytes.byteLength === 0) return;
        const header = new TextDecoder().decode(bytes.slice(0, 12));
        const mime = header.includes("<svg") ? "image/svg+xml" : "image/jpeg";
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        objectUrl = URL.createObjectURL(new Blob([copy], { type: mime }));
        setLoadedThumb({ path, url: objectUrl });
      })
      .catch(() => {
        if (active) setLoadedThumb(null);
      });
    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [project.thumbnailPath, service]);

  return (
    <article className="group overflow-hidden rounded-lg border border-border bg-panel shadow-sm transition-colors hover:border-primary/40">
      <Link
        href={`/editor?project=${encodeURIComponent(project.id)}`}
        aria-label={`Open ${project.name}`}
        className="block"
      >
        <div className="relative flex h-36 items-center justify-center bg-surface-2">
          {thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- local workspace blob thumbnail
            <img
              src={thumbnailUrl}
              alt={`${project.name} thumbnail`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              className="flex items-center justify-center rounded-md border border-border/60 bg-gradient-to-br from-primary/20 to-transparent"
              style={{ aspectRatio: `${ratio}`, height: "70%" }}
            >
              <Film className="h-6 w-6 text-primary/80" aria-hidden />
            </div>
          )}
          <div className="absolute right-2 top-2 flex gap-1">
            {archived ? <Badge variant="secondary">Archived</Badge> : null}
            {hasRecovery ? <Badge variant="warning">Recovery</Badge> : null}
          </div>
        </div>
      </Link>

      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold" title={project.name}>
              {project.name}
            </h3>
            <p className="mt-0.5 text-xs text-text-muted">
              Modified {formatProjectDate(project.updatedAt)} · Created{" "}
              {formatProjectDate(project.createdAt)}
            </p>
            {project.location ? (
              <p
                className="mt-0.5 truncate font-mono text-[11px] text-text-muted"
                title={project.location}
              >
                {project.location}
              </p>
            ) : null}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`More actions for ${project.name}`}
              >
                <MoreVertical className="h-4 w-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/editor?project=${encodeURIComponent(project.id)}`}>
                  <Play className="h-4 w-4" aria-hidden /> Open project
                </Link>
              </DropdownMenuItem>
              {onRename ? (
                <DropdownMenuItem onSelect={() => onRename(project)}>
                  <Pencil className="h-4 w-4" aria-hidden /> Rename
                </DropdownMenuItem>
              ) : null}
              {onDuplicate ? (
                <DropdownMenuItem onSelect={() => onDuplicate(project)}>
                  <Copy className="h-4 w-4" aria-hidden /> Duplicate
                </DropdownMenuItem>
              ) : null}
              {onManageBackups ? (
                <DropdownMenuItem onSelect={() => onManageBackups(project)}>
                  <History className="h-4 w-4" aria-hidden /> Backups &amp; restore
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onSelect={() =>
                  void (archived
                    ? restoreArchivedProject(project.id)
                    : archiveProject(project.id))
                }
              >
                {archived ? (
                  <>
                    <ArchiveRestore className="h-4 w-4" aria-hidden /> Restore project
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" aria-hidden /> Archive project
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-error focus:text-error"
                onSelect={() => onDelete?.(project)}
              >
                <Trash2 className="h-4 w-4" aria-hidden /> Delete project
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{project.aspectRatio}</Badge>
          <Badge variant="outline">
            {project.width}×{project.height}
          </Badge>
          <Badge variant="outline">{project.fps} FPS</Badge>
          <Badge variant="outline">
            {formatTimecode(project.durationMs ?? 0)}
          </Badge>
        </div>
      </div>
    </article>
  );
}
