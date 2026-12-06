"use client";

import { useEffect, useState } from "react";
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
import { BackupManagerDialog } from "@/features/projects/project-dialogs";
import type { StudioProject } from "@/features/projects/types";
import { useEditor } from "@/features/video-editor/editor-store";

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
  const [overflowOpen, setOverflowOpen] = useState(false);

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

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-sidebar px-2 sm:gap-3 sm:px-3">
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <Button asChild variant="ghost" size="icon" className="touch-target" aria-label="Back to projects">
          <Link href="/projects">
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" title={projectName}>
            {projectName}
          </p>
          <p className="hidden text-[11px] text-text-muted sm:block">
            Local project · auto-saved to workspace
          </p>
        </div>
        <Badge variant={badgeVariant} className="shrink-0">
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
        <div className="relative sm:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="touch-target"
            aria-label="More actions"
            aria-expanded={overflowOpen}
            onClick={() => setOverflowOpen((open) => !open)}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </Button>
          {overflowOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-full z-[var(--z-overlay)] mt-1 w-44 rounded-md border border-border bg-panel p-1 shadow-md"
            >
              {recoveryAvailable && onOpenRecovery ? (
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-accent"
                  onClick={() => {
                    setOverflowOpen(false);
                    onOpenRecovery();
                  }}
                >
                  Recover
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-accent"
                onClick={() => {
                  setOverflowOpen(false);
                  setBackupsOpen(true);
                }}
              >
                <History className="h-4 w-4" aria-hidden />
                Backups
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-accent"
                onClick={() => {
                  setOverflowOpen(false);
                  setSettingsOpen(true);
                }}
              >
                <Settings2 className="h-4 w-4" aria-hidden />
                Settings
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-accent"
                disabled={state.saveStatus === "saved" || state.saveStatus === "saving"}
                onClick={() => {
                  setOverflowOpen(false);
                  void saveNow();
                }}
              >
                <Save className="h-4 w-4" aria-hidden />
                Save
              </button>
            </div>
          ) : null}
        </div>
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
          aria-label="Export"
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
