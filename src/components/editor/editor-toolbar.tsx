"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  History,
  MoreHorizontal,
  Redo2,
  Save,
  Settings2,
  Undo2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BackupManagerDialog } from "@/features/projects/project-dialogs";
import type { StudioProject } from "@/features/projects/types";
import { useEditor } from "@/features/video-editor/editor-store";
import { validateComposition } from "@/lib/composition/validation";

import { ExportDialog } from "./export-dialog";
import { ProjectSettingsDialog } from "./project-settings-dialog";

const SAVE_STATUS_LABEL: Record<string, string> = {
  preview: "Preview only",
  saved: "Saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  error: "Save failed",
  recovery: "Recovery available",
};

export function EditorToolbar({
  projectName,
  project,
  missingCount = 0,
  recoveryAvailable = false,
  onOpenMissingMedia,
  onOpenRecovery,
}: {
  projectName: string;
  project: StudioProject;
  missingCount?: number;
  recoveryAvailable?: boolean;
  onOpenMissingMedia?: () => void;
  onOpenRecovery?: () => void;
}) {
  const { state, dispatch, canUndo, canRedo, undo, redo, saveNow } = useEditor();
  const [exportOpen, setExportOpen] = useState(false);
  const [backupsOpen, setBackupsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const editing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (editing) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveNow();
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        redo();
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [redo, saveNow, undo]);

  const effectiveStatus =
    recoveryAvailable && state.saveStatus === "saved"
      ? "recovery"
      : state.saveStatus;

  const badgeVariant =
    effectiveStatus === "saved"
      ? "success"
      : effectiveStatus === "error"
        ? "error"
        : "warning";

  const exportValidation = useMemo(
    () => validateComposition(state.composition, project.mediaItems),
    [state.composition, project.mediaItems],
  );
  const canExport = exportValidation.valid && missingCount === 0;
  const exportDisabledReason = !canExport
    ? exportValidation.errors[0]?.message ??
      (missingCount > 0
        ? "Relink missing media before exporting."
        : "Add clips to the timeline before exporting.")
    : undefined;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-sidebar px-2 sm:gap-3 sm:px-3">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
        <Button asChild variant="ghost" size="icon" className="touch-target shrink-0" aria-label="Back to projects">
          <Link href="/projects">
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" title={projectName}>
            {projectName}
          </p>
          <p className="hidden text-[11px] text-text-muted sm:block">
            Local project · auto-saved to workspace
          </p>
        </div>
        <Badge variant={badgeVariant} className="hidden max-w-[7rem] truncate sm:inline-flex">
          {SAVE_STATUS_LABEL[effectiveStatus] ?? effectiveStatus}
        </Badge>
        {recoveryAvailable && onOpenRecovery ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="hidden touch-target sm:inline-flex"
            onClick={onOpenRecovery}
          >
            Recover
          </Button>
        ) : null}
        {missingCount > 0 && onOpenMissingMedia ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenMissingMedia}
            aria-label="Relink missing media"
            className="border-warning/50 text-warning touch-target"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">{missingCount} missing</span>
          </Button>
        ) : null}
        {state.saveError ? (
          <span className="hidden truncate text-[11px] text-error sm:inline" role="alert">
            {state.saveError}
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-0.5 sm:gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="touch-target"
          onClick={undo}
          disabled={!canUndo}
          aria-label="Undo"
          title="Undo (Ctrl/Cmd+Z)"
        >
          <Undo2 className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="touch-target"
          onClick={redo}
          disabled={!canRedo}
          aria-label="Redo"
          title="Redo (Ctrl/Cmd+Shift+Z)"
        >
          <Redo2 className="h-4 w-4" aria-hidden />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="touch-target sm:hidden"
              aria-label="More actions"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" collisionPadding={12} className="min-w-[11rem]">
            {recoveryAvailable && onOpenRecovery ? (
              <DropdownMenuItem
                className="touch-target"
                onSelect={() => onOpenRecovery()}
              >
                Recover
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              className="touch-target"
              onSelect={() => setBackupsOpen(true)}
            >
              <History className="h-4 w-4" aria-hidden />
              Backups
            </DropdownMenuItem>
            <DropdownMenuItem
              className="touch-target"
              onSelect={() => setSettingsOpen(true)}
            >
              <Settings2 className="h-4 w-4" aria-hidden />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              className="touch-target"
              disabled={state.saveStatus === "saved" || state.saveStatus === "saving"}
              onSelect={() => {
                void saveNow();
              }}
            >
              <Save className="h-4 w-4" aria-hidden />
              Save
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="icon"
          className="hidden touch-target sm:inline-flex"
          onClick={() => setBackupsOpen(true)}
          aria-label="Project backups"
          title="Backups & restore"
        >
          <History className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="hidden touch-target sm:inline-flex"
          onClick={() => setSettingsOpen(true)}
          aria-label="Project settings"
          title="Project settings & export history"
        >
          <Settings2 className="h-4 w-4" aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="hidden touch-target sm:inline-flex"
          onClick={() => void saveNow()}
          disabled={state.saveStatus === "saved" || state.saveStatus === "saving"}
          aria-label="Save project"
        >
          <Save className="h-4 w-4" aria-hidden />
          Save
        </Button>
        <Button
          size="sm"
          className="touch-target"
          onClick={() => setExportOpen(true)}
          disabled={!canExport}
          aria-label={canExport ? "Export" : `Export unavailable: ${exportDisabledReason}`}
          title={canExport ? "Export video" : exportDisabledReason}
        >
          <Download className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Export</span>
        </Button>
      </div>

      <ExportDialog project={project} open={exportOpen} onOpenChange={setExportOpen} />
      <BackupManagerDialog
        project={project}
        open={backupsOpen}
        onOpenChange={setBackupsOpen}
        onRestored={(restored) =>
          dispatch({
            type: "SYNC_EXTERNAL_COMPOSITION",
            composition: restored.composition,
          })
        }
      />
      <ProjectSettingsDialog
        project={project}
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onSettingsApplied={(updated) =>
          dispatch({
            type: "SYNC_EXTERNAL_COMPOSITION",
            composition: updated.composition,
          })
        }
      />
    </header>
  );
}
