"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2 } from "lucide-react";

import { MediaLibraryPanel } from "@/components/media/media-library-panel";
import { Timeline } from "@/components/timeline/timeline";
import { Button } from "@/components/ui/button";
import { ASPECT_RATIO_OPTIONS } from "@/features/projects/options";
import { RecoveryDialog } from "@/features/projects/project-dialogs";
import { useProjects } from "@/features/projects/projects-provider";
import type { StudioProject } from "@/features/projects/types";
import { EditorProvider, useEditor } from "@/features/video-editor/editor-store";
import { getToolDefinition } from "@/features/video-editor/tools";
import { useEditorShortcuts } from "@/features/video-editor/use-editor-shortcuts";
import { WorkspaceGate } from "@/features/workspace/workspace-gate";
import { useIsDesktopEditor, useIsWideEditor } from "@/hooks/use-media-query";
import { usePlatform } from "@/hooks/use-platform";
import {
  detectMissingProjectMedia,
  type MissingMediaItemReport,
  type RecoveryInspection,
} from "@/lib/projects";
import type { ProjectComposition } from "@/types/composition";

import { EditorSheet } from "./editor-sheet";
import { EditorToolbar } from "./editor-toolbar";
import { LeftToolsPanel } from "./left-tools-panel";
import { MissingMediaDialog } from "./missing-media-dialog";
import { PreviewStage } from "./preview-stage";
import { PropertiesPanel } from "./properties-panel";

function EditorLayout({
  project,
  recovery,
  onClearRecovery,
}: {
  project: StudioProject;
  recovery: RecoveryInspection | null;
  onClearRecovery: () => void;
}) {
  const { service } = usePlatform();
  const { state, dispatch } = useEditor();
  useEditorShortcuts();
  const isWide = useIsWideEditor();
  const isTabletOrUp = useIsDesktopEditor();
  const [detectedMissing, setDetectedMissing] = useState<MissingMediaItemReport[]>([]);
  const [missingOpen, setMissingOpen] = useState(false);
  const [recoveryDismissed, setRecoveryDismissed] = useState(false);
  const [recoveryDialogRequested, setRecoveryDialogRequested] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<"tools" | "media" | null>(null);

  const missingItems = project.mediaItems.length > 0 ? detectedMissing : [];
  const shouldPromptRecovery = Boolean(
    recovery?.available && recovery.valid && recovery.newerThanSaved && !recoveryDismissed,
  );
  const recoveryOpen = recoveryDialogRequested || shouldPromptRecovery;
  const tool = getToolDefinition(state.tool);

  useEffect(() => {
    if (!service || project.mediaItems.length === 0) {
      return;
    }
    let active = true;
    void detectMissingProjectMedia({
      mediaItems: project.mediaItems,
      composition: state.composition,
      mediaService: service.media,
    }).then((items) => {
      if (active) {
        setDetectedMissing(items);
      }
    });
    return () => {
      active = false;
    };
  }, [project.mediaItems, service, state.composition]);

  useEffect(() => {
    const openMissing = () => setMissingOpen(true);
    window.addEventListener("video-studio:open-missing-media", openMissing);
    return () => window.removeEventListener("video-studio:open-missing-media", openMissing);
  }, []);

  const aspectRatio =
    ASPECT_RATIO_OPTIONS.find((option) => option.id === project.aspectRatio)?.ratio ?? 16 / 9;
  const resolution = { width: project.width, height: project.height };
  const showInlineMedia = isWide && state.tool === "media";
  const sheetPlacement = isTabletOrUp ? "right" : "bottom";
  const activeSheet = isWide ? null : mobileSheet;

  return (
    <div className="editor-shell-height flex flex-col overflow-hidden bg-background">
      <EditorToolbar
        projectName={project.name}
        project={project}
        missingCount={missingItems.length}
        recoveryAvailable={Boolean(recovery?.available)}
        onOpenMissingMedia={() => setMissingOpen(true)}
        onOpenRecovery={() => setRecoveryDialogRequested(true)}
      />
      {!isTabletOrUp ? (
        <div
          className="border-b border-border bg-surface-2 px-3 py-2 text-xs text-text-secondary"
          role="status"
        >
          Easy Editing is designed for a desktop-sized viewport (about 1024×700 or larger). You can
          browse projects on a phone, but editing and export work best on a computer.
        </div>
      ) : null}
      <WorkspaceGate>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
          <h1 className="sr-only">Video editor workspace</h1>
          <LeftToolsPanel orientation="vertical" />
          {showInlineMedia ? <MediaLibraryPanel project={project} /> : null}
          <PreviewStage project={project} aspectRatio={aspectRatio} />
          <PropertiesPanel project={project} resolution={resolution} />
        </main>
        <Timeline mediaItems={project.mediaItems} />
        {!isWide ? (
          <LeftToolsPanel
            orientation="horizontal"
            onToolSelected={(toolId) => {
              setMobileSheet(toolId === "media" ? "media" : "tools");
            }}
          />
        ) : null}
      </WorkspaceGate>

      <EditorSheet
        open={activeSheet === "tools"}
        title={tool.label}
        onClose={() => setMobileSheet(null)}
        placement={sheetPlacement}
      >
        <PropertiesPanel
          project={project}
          resolution={resolution}
          forceExpanded
          hideChrome
          className="flex min-h-0 w-full flex-1 flex-col border-0"
        />
      </EditorSheet>
      <EditorSheet
        open={activeSheet === "media"}
        title="Media library"
        onClose={() => setMobileSheet(null)}
        placement={sheetPlacement}
      >
        <MediaLibraryPanel
          project={project}
          className="flex min-h-0 w-full flex-1 flex-col border-0"
        />
      </EditorSheet>

      <MissingMediaDialog
        project={project}
        missingItems={missingItems}
        open={missingOpen}
        onOpenChange={setMissingOpen}
      />
      <RecoveryDialog
        inspection={recovery}
        open={recoveryOpen}
        onOpenChange={(open) => {
          setRecoveryDialogRequested(open);
          if (!open) {
            setRecoveryDismissed(true);
          }
        }}
        onRestored={(restored) => {
          dispatch({
            type: "SYNC_EXTERNAL_COMPOSITION",
            composition: restored.composition,
          });
          onClearRecovery();
        }}
        onDismissed={onClearRecovery}
      />
    </div>
  );
}

/**
 * Full editor experience. Every tool lives inside this single editor surface,
 * driven by one versioned composition model.
 */
export function EditorShell({ projectId }: { projectId: string }) {
  const {
    getProject,
    openProject,
    saveProject,
    saveRecovery,
    dismissRecovery,
    isHydrated,
    loading,
    error,
  } = useProjects();
  const [openError, setOpenError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<RecoveryInspection | null>(null);
  const hydrated = isHydrated(projectId);
  const project = getProject(projectId);

  useEffect(() => {
    if (hydrated || loading || !project) {
      return;
    }
    let active = true;
    void openProject(projectId)
      .then((outcome) => {
        if (active) {
          setOpenError(null);
          setRecovery(outcome.recovery.available ? outcome.recovery : null);
        }
      })
      .catch((cause) => {
        if (active) {
          setOpenError(
            cause instanceof Error ? cause.message : "Unable to open project.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [hydrated, loading, openProject, project, projectId]);

  const handleSave = useCallback(
    async (
      composition: ProjectComposition,
      reason: "saved" | "autosaved" = "saved",
    ) => {
      const current = getProject(projectId);
      if (!current) return;
      await saveProject({ ...current, composition }, { reason });
      await dismissRecovery(projectId);
      setRecovery(null);
    },
    [dismissRecovery, getProject, projectId, saveProject],
  );

  const handleRecoverySnapshot = useCallback(
    async (composition: ProjectComposition) => {
      const current = getProject(projectId);
      if (!current) return;
      await saveRecovery({ ...current, composition }, "editing");
    },
    [getProject, projectId, saveRecovery],
  );

  if ((loading || (project && !hydrated)) && !openError) {
    return (
      <div className="editor-shell-height flex items-center justify-center gap-2 text-sm text-text-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Loading project…
      </div>
    );
  }

  if (!project || openError) {
    return (
      <div className="editor-shell-height flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md space-y-4 rounded-lg border border-border bg-panel p-4 text-center sm:p-6">
          <AlertTriangle className="mx-auto h-6 w-6 text-warning" aria-hidden />
          <div>
            <h1 className="text-lg font-semibold">Project not found</h1>
            <p className="mt-1 text-sm text-text-muted">
              {openError ?? error ?? "Open or create a local project before editing."}
            </p>
          </div>
          <Button asChild>
            <Link href="/projects">Back to projects</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <EditorProvider
      key={project.id}
      project={project}
      onSave={handleSave}
      onRecoverySnapshot={handleRecoverySnapshot}
    >
      <EditorLayout
        project={project}
        recovery={recovery}
        onClearRecovery={() => setRecovery(null)}
      />
    </EditorProvider>
  );
}
