"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSearch, FolderSearch, Link2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProjects } from "@/features/projects/projects-provider";
import type { StudioProject } from "@/features/projects/types";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import {
  batchRelinkProjectMedia,
  type MissingMediaItemReport,
} from "@/lib/projects";

export function MissingMediaDialog({
  project,
  missingItems,
  open,
  onOpenChange,
  onRelinked,
}: {
  project: StudioProject;
  missingItems: MissingMediaItemReport[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRelinked?: (updated: StudioProject) => void;
}) {
  const { service } = usePlatform();
  const { workspace } = useWorkspace();
  const { saveProject } = useProjects();
  const rowInputRef = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);
  const [activeMediaId, setActiveMediaId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runBatchRelink = async (
    files: File[],
    targetId: string | null,
  ) => {
    if (!service || !workspace || files.length === 0) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const registered = await service.media.registerFiles(files);
      const replacements: { existingMediaId: string; source: (typeof registered)[number] }[] = [];

      if (targetId && registered[0]) {
        replacements.push({ existingMediaId: targetId, source: registered[0] });
      } else {
        for (const source of registered) {
          const match = missingItems.find(
            (item) =>
              item.media.name.toLowerCase() === source.name.toLowerCase() &&
              !replacements.some((r) => r.existingMediaId === item.media.id),
          );
          if (match) {
            replacements.push({ existingMediaId: match.media.id, source });
          }
        }
        if (replacements.length === 0 && missingItems.length === 1 && registered[0]) {
          replacements.push({
            existingMediaId: missingItems[0]!.media.id,
            source: registered[0],
          });
        }
      }

      if (replacements.length === 0) {
        setError(
          "None of the selected files matched missing media filenames. Use Relink next to a specific item to map it directly.",
        );
        return;
      }

      const outcome = await batchRelinkProjectMedia({
        mediaItems: project.mediaItems,
        replacements,
        mediaService: service.media,
        fileService: service.files,
        workspaceRoot: workspace.rootPath,
        projectId: project.id,
      });

      if (outcome.relinkedIds.length > 0) {
        const updated = await saveProject({
          ...project,
          mediaItems: outcome.updatedMediaItems,
        });
        onRelinked?.(updated);
        setNotice(
          `Relinked ${outcome.relinkedIds.length} media file${outcome.relinkedIds.length === 1 ? "" : "s"} while preserving timeline clip IDs.`,
        );
      }

      if (outcome.failed.length > 0) {
        setError(outcome.failed.map((f) => f.message).join(" "));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Relinking failed.");
    } finally {
      setBusy(false);
      setActiveMediaId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-warning">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            Missing media references ({missingItems.length})
          </DialogTitle>
          <DialogDescription>
            Original source files remain untouched; select replacement files to restore offline clips while keeping stable media IDs and timeline edits intact.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={rowInputRef}
          type="file"
          className="sr-only"
          aria-label="Locate replacement media file"
          onChange={(event) => {
            const list = event.target.files ? Array.from(event.target.files) : [];
            void runBatchRelink(list, activeMediaId);
            event.currentTarget.value = "";
          }}
        />
        <input
          ref={batchInputRef}
          type="file"
          multiple
          className="sr-only"
          aria-label="Locate multiple replacement media files"
          onChange={(event) => {
            const list = event.target.files ? Array.from(event.target.files) : [];
            void runBatchRelink(list, null);
            event.currentTarget.value = "";
          }}
        />

        {notice ? (
          <p className="flex items-center gap-1.5 rounded-md border border-success/40 bg-success/10 p-2.5 text-xs text-success">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {notice}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-md border border-error/40 bg-error/10 p-2.5 text-xs text-error">
            {error}
          </p>
        ) : null}

        <div className="max-h-72 space-y-2 overflow-y-auto">
          {missingItems.length === 0 ? (
            <p className="rounded-md border border-border bg-surface-2 p-3 text-xs text-success">
              All project media references are currently available.
            </p>
          ) : (
            missingItems.map((entry) => (
              <div
                key={entry.media.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-2 p-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-foreground">
                      {entry.media.name}
                    </span>
                    <Badge variant="outline">{entry.media.kind}</Badge>
                    {entry.usageCount > 0 ? (
                      <Badge variant="warning">
                        Used in {entry.usageCount} clip{entry.usageCount === 1 ? "" : "s"}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="truncate font-mono text-[11px] text-text-muted" title={entry.media.sourcePath}>
                    Original path: {entry.media.sourcePath}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setActiveMediaId(entry.media.id);
                    rowInputRef.current?.click();
                  }}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden />
                  Relink file
                </Button>
              </div>
            ))
          )}
        </div>

        <DialogFooter>
          {missingItems.length > 1 ? (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => batchInputRef.current?.click()}
            >
              <FolderSearch className="h-3.5 w-3.5" aria-hidden />
              Match multiple files…
            </Button>
          ) : null}
          <Button type="button" onClick={() => onOpenChange(false)}>
            <FileSearch className="h-3.5 w-3.5" aria-hidden />
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
