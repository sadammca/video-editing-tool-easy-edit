"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import {
  buildExportFilename,
  resolveExportDimensions,
  runExportPreflight,
  startExportWorkflow,
  type ExportPreflightResult,
} from "@/features/export";
import { useOptionalProjects } from "@/features/projects/projects-provider";
import type { StudioProject } from "@/features/projects/types";
import { useEditor } from "@/features/video-editor/editor-store";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import { dropDanglingBackground } from "@/lib/composition/sanitize";
import { removeClip } from "@/lib/composition/timeline";
import { validateComposition } from "@/lib/composition/validation";
import { browserRenderLoadWarning } from "@/lib/export/browser-render-args";
import { formatTimecode } from "@/lib/utilities/format";
import type { ExportCapabilities, ExportProgress } from "@/types/export";

import { Cinematic3DLoader } from "./export/cinematic-3d-loader";
import { DownloadProgress } from "./export/download-progress";
import { ExportConfirmation } from "./export/export-confirmation";
import { ExportError } from "./export/export-error";
import { ExportHeader } from "./export/export-header";
import {
  estimateOutputBytes,
  isExportBusy,
  mapProgressToPhase,
  type ExportUiPhase,
} from "./export/export-phase";
import { EXPORT_PRESETS, matchExportPreset, type ExportPresetId } from "./export/export-presets";
import { ExportPresetsPanel } from "./export/export-presets-panel";
import { ExportSettingsPanel } from "./export/export-settings";
import { ExportSuccess } from "./export/export-success";
import { ProjectValidation } from "./export/project-validation";
import { RenderingProgress } from "./export/rendering-progress";

const OPEN_MISSING_MEDIA_EVENT = "video-studio:open-missing-media";

function triggerDownload(url: string, name: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function sanitizeFilenameBase(value: string): string {
  return value
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function notifyExportComplete(filename: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification("Export completed", {
      body: `${filename} is ready to download.`,
      silent: false,
    });
  } catch {
    // Some browsers require a service worker for Notification construction.
  }
}

type ConfirmKind = "close" | "cancel-export" | null;

/**
 * Persistent Export Video modal. Visibility is controlled by `open`; export
 * processing phases never auto-close or navigate away from the editor.
 */
export function ExportDialog({
  project,
  open,
  onOpenChange,
}: {
  project: StudioProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { service } = usePlatform();
  const { workspace } = useWorkspace();
  const projectsContext = useOptionalProjects();
  const recordExport = projectsContext?.recordExport;
  const { state, updateComposition } = useEditor();
  const projectComposition = state.composition;
  const composition = useMemo(
    () => dropDanglingBackground(projectComposition, project.mediaItems),
    [project.mediaItems, projectComposition],
  );
  const backgroundRepaired = composition !== projectComposition;

  useEffect(() => {
    if (open && backgroundRepaired) {
      updateComposition((current) => dropDanglingBackground(current, project.mediaItems));
    }
  }, [backgroundRepaired, open, project.mediaItems, updateComposition]);

  const settings = composition.exportSettings;
  const defaultFilename = buildExportFilename(project.name, settings.format);
  const defaultBase = defaultFilename.replace(/\.[^.]+$/, "");
  const configuredFolder = project.projectSettings?.defaultExportLocation?.trim();

  const [filenameOverride, setFilenameOverride] = useState<string | null>(null);
  const [destination, setDestination] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<ExportCapabilities | null>(null);
  const [preflight, setPreflight] = useState<ExportPreflightResult | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [phase, setPhase] = useState<ExportUiPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [confirmKind, setConfirmKind] = useState<ConfirmKind>(null);
  const [notifyWhenDone, setNotifyWhenDone] = useState(false);
  const [outputBytes, setOutputBytes] = useState<number | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const stopPollingRef = useRef<(() => void) | null>(null);
  const downloadUrlRef = useRef<string | null>(null);
  const autoDownloadedRef = useRef(false);
  const phaseRef = useRef<ExportUiPhase>("idle");

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const filenameBase = filenameOverride ?? defaultBase;
  const filename = `${sanitizeFilenameBase(filenameBase) || defaultBase}.${settings.format}`;
  const defaultLocation = configuredFolder
    ? `${configuredFolder.replace(/\/+$/, "")}/${filename}`
    : workspace
      ? `${workspace.rootPath}/Exports/${filename}`
      : `Exports/${filename}`;

  const releaseDownloadUrl = () => {
    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
    setDownloadUrl(null);
  };

  const resetProcessingState = () => {
    stopPollingRef.current?.();
    stopPollingRef.current = null;
    releaseDownloadUrl();
    setJobId(null);
    setProgress(null);
    setError(null);
    setStarting(false);
    setConfirmKind(null);
    setOutputBytes(null);
    setDownloadFailed(false);
    setStartedAtMs(null);
    setElapsedMs(0);
    autoDownloadedRef.current = false;
    setPhase("idle");
  };

  const syncValidation = useMemo(
    () => validateComposition(composition, project.mediaItems),
    [composition, project.mediaItems],
  );
  const outputDimensions = useMemo(
    () => resolveExportDimensions(settings.aspectRatio, settings.resolution),
    [settings.aspectRatio, settings.resolution],
  );

  const available = capabilities
    ? capabilities.available
    : Boolean(service?.exports.isAvailable());
  const effectiveLocation = destination ?? defaultLocation;
  const supportedFormats =
    capabilities && capabilities.supportedFormats.length > 0 ? capabilities.supportedFormats : null;
  const formatOptions = [
    { value: "mp4" as const, label: "MP4 · H.264" },
    { value: "mov" as const, label: "MOV" },
    { value: "webm" as const, label: "WebM · VP9" },
  ].map((option) => {
    const unsupported = supportedFormats ? !supportedFormats.includes(option.value) : false;
    return {
      ...option,
      disabled: unsupported,
      label: unsupported ? `${option.label} (not available here)` : option.label,
    };
  });
  const formatUnsupported = supportedFormats ? !supportedFormats.includes(settings.format) : false;
  const activePreset = matchExportPreset(settings);
  const estimatedBytes = estimateOutputBytes({
    width: outputDimensions.width,
    height: outputDimensions.height,
    durationMs: preflight?.durationMs ?? syncValidation.durationMs,
    frameRate: settings.frameRate,
    quality: settings.quality,
    bitrateKbps: settings.bitrateKbps,
  });

  useEffect(() => {
    if (!open || !service) {
      return;
    }
    let active = true;
    if (service.exports.getCapabilities) {
      void service.exports.getCapabilities().then((caps) => {
        if (active) setCapabilities(caps);
      });
    }
    void service.exports.prepare?.();
    void runExportPreflight({
      composition,
      mediaItems: project.mediaItems,
      mediaService: service.media,
      outputPath: effectiveLocation,
      workspaceRoot: workspace?.rootPath,
    }).then((result) => {
      if (active) setPreflight(result);
    });
    return () => {
      active = false;
    };
  }, [composition, effectiveLocation, open, project.mediaItems, service, workspace?.rootPath]);

  useEffect(() => {
    return () => {
      stopPollingRef.current?.();
      stopPollingRef.current = null;
      if (downloadUrlRef.current) {
        URL.revokeObjectURL(downloadUrlRef.current);
        downloadUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!startedAtMs || !isExportBusy(phase)) return;
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAtMs);
    }, 250);
    return () => window.clearInterval(timer);
  }, [phase, startedAtMs]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const update = (patch: Partial<typeof settings>) =>
    updateComposition((next) => ({
      ...next,
      exportSettings: { ...next.exportSettings, ...patch },
    }));

  const busy = isExportBusy(phase) || Boolean(jobId) || starting;
  const closeProtected = busy;

  const requestClose = () => {
    if (closeProtected) {
      setConfirmKind("close");
      return;
    }
    resetProcessingState();
    setFilenameOverride(null);
    onOpenChange(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      requestClose();
      return;
    }
    onOpenChange(true);
  };

  const chooseDestination = async () => {
    if (!service?.exports.pickDestination) return;
    try {
      const picked = await service.exports.pickDestination(filename, settings.format);
      if (picked) setDestination(picked);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not choose an export location.",
      );
      setPhase("error");
    }
  };

  const applyPreset = (id: ExportPresetId) => {
    const preset = EXPORT_PRESETS.find((item) => item.id === id);
    if (!preset) return;
    update({
      format: preset.settings.format,
      resolution: preset.settings.resolution,
      aspectRatio: preset.settings.aspectRatio,
      frameRate: preset.settings.frameRate,
      quality: preset.settings.quality,
      bitrateKbps: preset.settings.bitrateKbps ?? null,
    });
  };

  const beginDownloadExperience = async (url: string, name: string) => {
    setPhase("downloading");
    setDownloadFailed(false);
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      setOutputBytes(blob.size);
      triggerDownload(url, name);
      if (notifyWhenDone) {
        void notifyExportComplete(name);
        setToast(`${name} is ready.`);
      }
      setPhase("completed");
    } catch {
      try {
        triggerDownload(url, name);
        setPhase("completed");
      } catch {
        setDownloadFailed(true);
        setPhase("error");
        setError("The rendered file could not be downloaded.");
      }
    }
  };

  const startExport = async () => {
    if (!service || !available || busy) return;
    setStarting(true);
    setError(null);
    setProgress(null);
    setConfirmKind(null);
    setDownloadFailed(false);
    setOutputBytes(null);
    autoDownloadedRef.current = false;
    releaseDownloadUrl();
    setPhase("validating");
    setStartedAtMs(Date.now());
    setElapsedMs(0);
    try {
      const check = await runExportPreflight({
        composition,
        mediaItems: project.mediaItems,
        mediaService: service.media,
        outputPath: effectiveLocation,
        workspaceRoot: workspace?.rootPath,
      });
      setPreflight(check);
      if (!check.valid) {
        setError(check.errors[0]?.message ?? "Project validation failed.");
        setPhase("error");
        return;
      }

      setPhase("initializing");
      const workflow = await startExportWorkflow({
        exports: service.exports,
        request: {
          projectId: project.id,
          format: settings.format,
          destination: effectiveLocation,
          workspaceRoot: workspace?.rootPath,
          mediaItems: project.mediaItems,
          composition,
        },
        onProgress: (next) => {
          setProgress(next);
          const mapped = mapProgressToPhase(next);
          if (mapped && mapped !== "ready") {
            setPhase(mapped);
          }
          if (next.completed) {
            setJobId(null);
            if (next.downloadUrl && downloadUrlRef.current !== next.downloadUrl) {
              downloadUrlRef.current = next.downloadUrl;
              setDownloadUrl(next.downloadUrl);
            }
            if (recordExport) {
              void recordExport({
                projectId: project.id,
                filename: next.outputFilename ?? filename,
                outputPath:
                  next.outputPath ??
                  (next.downloadUrl ? (next.outputFilename ?? filename) : effectiveLocation),
                format: settings.format,
                width: outputDimensions.width,
                height: outputDimensions.height,
                frameRate: settings.frameRate,
                durationMs: check.durationMs,
                status: "completed",
              }).catch(() => undefined);
            }
            const url = next.downloadUrl ?? downloadUrlRef.current;
            const name = next.outputFilename ?? filename;
            if (url && !autoDownloadedRef.current) {
              autoDownloadedRef.current = true;
              void beginDownloadExperience(url, name);
            } else {
              setPhase(url ? "ready" : "completed");
              if (notifyWhenDone) {
                void notifyExportComplete(name);
                setToast(`${name} is ready.`);
              }
            }
          } else if (next.failed) {
            setJobId(null);
            const cancelled =
              /cancel/i.test(next.stage) || /cancel/i.test(next.error ?? "");
            setError(next.error ?? (cancelled ? "Export cancelled." : "Export failed."));
            setPhase(cancelled ? "cancelled" : "error");
            if (recordExport && !cancelled) {
              void recordExport({
                projectId: project.id,
                filename,
                outputPath: effectiveLocation,
                format: settings.format,
                width: outputDimensions.width,
                height: outputDimensions.height,
                frameRate: settings.frameRate,
                durationMs: check.durationMs,
                status: "failed",
                error: next.error ?? "Export failed.",
              }).catch(() => undefined);
            }
          }
        },
      });
      stopPollingRef.current = workflow.stopPolling;
      setJobId(workflow.jobId);
      setPhase("rendering");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The export could not start.");
      setPhase("error");
    } finally {
      setStarting(false);
    }
  };

  const performCancelExport = async () => {
    stopPollingRef.current?.();
    stopPollingRef.current = null;
    if (jobId && service?.exports.cancel) {
      try {
        await service.exports.cancel(jobId);
      } catch {
        // Cancellation is best-effort; UI returns to idle.
      }
    }
    setJobId(null);
    setProgress(null);
    setError(null);
    setConfirmKind(null);
    setStartedAtMs(null);
    setElapsedMs(0);
    autoDownloadedRef.current = false;
    setPhase("cancelled");
    window.setTimeout(() => {
      if (phaseRef.current === "cancelled") setPhase("idle");
    }, 400);
  };

  const cancelExport = () => {
    setConfirmKind("cancel-export");
  };

  const handleNotifyToggle = async (value: boolean) => {
    setNotifyWhenDone(value);
    if (!value || typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Permission prompt may be blocked; in-app toast remains as fallback.
      }
    }
  };

  const validationErrors = preflight?.errors ?? syncValidation.errors;
  const validationWarnings = preflight?.warnings ?? syncValidation.warnings;
  const durationMs = preflight?.durationMs ?? syncValidation.durationMs;
  const canRender =
    available &&
    !formatUnsupported &&
    validationErrors.length === 0 &&
    !busy &&
    phase !== "completed" &&
    phase !== "ready" &&
    phase !== "downloading";
  const loadWarning =
    available && service?.info.isBrowser
      ? browserRenderLoadWarning(outputDimensions.width, outputDimensions.height, durationMs)
      : null;
  const downloadName = progress?.outputFilename ?? filename;
  const showSettings = phase === "idle" || phase === "cancelled";
  const showRendering =
    phase === "validating" ||
    phase === "initializing" ||
    phase === "rendering" ||
    phase === "finalizing";
  const canShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function" && Boolean(downloadUrl);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="export-cinematic flex max-h-[min(94dvh,52rem)] w-[calc(100%-1rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:w-full"
        aria-describedby="export-description"
        onEscapeKeyDown={(event) => {
          if (closeProtected) {
            event.preventDefault();
            setConfirmKind("close");
          }
        }}
        onPointerDownOutside={(event) => {
          if (closeProtected) {
            event.preventDefault();
            setConfirmKind("close");
          }
        }}
        onInteractOutside={(event) => {
          if (closeProtected) {
            event.preventDefault();
          }
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 px-4 pt-4 sm:px-6 sm:pt-5">
            <ExportHeader onClose={requestClose} />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:items-start">
              <div className="flex justify-center lg:sticky lg:top-0 lg:justify-start">
                <Cinematic3DLoader phase={phase} />
              </div>

              <div className="min-w-0 space-y-4">
                {confirmKind ? (
                  <ExportConfirmation
                    title={
                      confirmKind === "close"
                        ? "Export is currently in progress"
                        : "Cancel this export?"
                    }
                    description={
                      confirmKind === "close"
                        ? "Export is currently in progress. Are you sure you want to cancel and close?"
                        : "Stopping the export discards the in-progress render. Temporary files will be cleaned up."
                    }
                    confirmLabel={
                      confirmKind === "close" ? "Cancel Export and Close" : "Cancel Export"
                    }
                    onCancel={() => setConfirmKind(null)}
                    onConfirm={() => {
                      const kind = confirmKind;
                      void performCancelExport().then(() => {
                        if (kind === "close") {
                          resetProcessingState();
                          setFilenameOverride(null);
                          onOpenChange(false);
                        }
                      });
                    }}
                  />
                ) : null}

                {showSettings ? (
                  <>
                    {service?.info.isBrowser ? (
                      <div
                        className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-xs text-text-secondary"
                        role="status"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                        <div>
                          <p className="font-medium text-text-primary">Keep this tab open</p>
                          <p className="mt-0.5 text-text-muted">
                            Browser export runs in this page with ffmpeg.wasm. Closing or refreshing
                            the tab cancels the job and discards partial output. MP4 and MOV only.
                          </p>
                        </div>
                      </div>
                    ) : null}
                    <ExportPresetsPanel
                      activeId={activePreset}
                      disabled={busy}
                      onSelect={applyPreset}
                    />
                    <ExportSettingsPanel
                      settings={settings}
                      formatOptions={formatOptions}
                      filenameBase={filenameBase}
                      filenameExtension={settings.format}
                      effectiveLocation={effectiveLocation}
                      estimatedBytes={estimatedBytes}
                      outputSummary={`Duration ${formatTimecode(durationMs)} · ${outputDimensions.width}×${outputDimensions.height} @ ${settings.frameRate} FPS`}
                      disabled={busy}
                      canPickDestination={Boolean(service?.exports.pickDestination)}
                      notifyWhenDone={notifyWhenDone}
                      onNotifyWhenDoneChange={(value) => void handleNotifyToggle(value)}
                      onChange={update}
                      onFilenameBaseChange={(value) => {
                        setFilenameOverride(value);
                      }}
                      onChooseDestination={() => void chooseDestination()}
                    />
                  </>
                ) : null}

                {!available ? (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--export-warning)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--export-warning)_10%,transparent)] p-3 text-xs text-[color:var(--export-warning)]"
                    role="status"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <div>
                      <p className="font-medium">Native renderer unavailable</p>
                      <p className="mt-0.5 text-[color:var(--export-text-secondary)]">
                        {capabilities?.reason ??
                          "Export requires the Tauri desktop runtime with FFmpeg installed. This build validates the project and compiles the render plan without faking a rendered file."}
                      </p>
                    </div>
                  </div>
                ) : null}

                {available && formatUnsupported ? (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--export-warning)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--export-warning)_10%,transparent)] p-3 text-xs text-[color:var(--export-warning)]"
                    role="status"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <p>
                      This project is set to {settings.format.toUpperCase()}, which this renderer
                      cannot produce. Choose another format to export.
                    </p>
                  </div>
                ) : null}

                {available && capabilities?.reason ? (
                  <p className="text-[11px] text-[color:var(--export-text-secondary)]">
                    {capabilities.reason}
                  </p>
                ) : null}

                {loadWarning ? (
                  <div
                    className="flex items-start gap-2 rounded-xl border border-[color:color-mix(in_srgb,var(--export-warning)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--export-warning)_10%,transparent)] p-3 text-xs text-[color:var(--export-warning)]"
                    role="status"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <p>{loadWarning}</p>
                  </div>
                ) : null}

                {showSettings ? (
                  <ProjectValidation
                    errors={validationErrors}
                    warnings={validationWarnings}
                    onLocateMissingMedia={() => {
                      window.dispatchEvent(new Event(OPEN_MISSING_MEDIA_EVENT));
                    }}
                    onRemoveInvalidReference={(clipId) => {
                      updateComposition((current) => removeClip(current, clipId));
                    }}
                  />
                ) : null}

                {showRendering ? (
                  <RenderingProgress
                    phase={phase}
                    progress={progress}
                    elapsedMs={elapsedMs}
                    processedBytes={estimatedBytes && progress?.percent != null
                      ? Math.round((estimatedBytes * progress.percent) / 100)
                      : null}
                  />
                ) : null}

                {phase === "downloading" || downloadFailed ? (
                  <DownloadProgress
                    filename={downloadName}
                    percent={downloadFailed ? null : 100}
                    downloadedBytes={outputBytes}
                    totalBytes={outputBytes}
                    speedBytesPerSec={null}
                    etaSeconds={null}
                    status={
                      downloadFailed
                        ? "Download failed"
                        : "Saving the rendered file to your downloads…"
                    }
                    failed={downloadFailed}
                    onRetry={
                      downloadUrl
                        ? () => void beginDownloadExperience(downloadUrl, downloadName)
                        : undefined
                    }
                  />
                ) : null}

                {phase === "completed" || phase === "ready" ? (
                  <ExportSuccess
                    filename={downloadName}
                    fileSizeBytes={outputBytes}
                    durationLabel={formatTimecode(durationMs)}
                    resolutionLabel={`${outputDimensions.width}×${outputDimensions.height}`}
                    frameRate={settings.frameRate}
                    format={settings.format}
                    canDownload={Boolean(downloadUrl)}
                    canShare={canShare}
                    onPlay={() => {
                      if (!downloadUrl) return;
                      window.open(downloadUrl, "_blank", "noopener,noreferrer");
                    }}
                    onDownload={() => {
                      if (!downloadUrl) return;
                      triggerDownload(downloadUrl, downloadName);
                    }}
                    onShare={() => {
                      if (!downloadUrl || !navigator.share) return;
                      void (async () => {
                        try {
                          const response = await fetch(downloadUrl);
                          const blob = await response.blob();
                          const file = new File([blob], downloadName, { type: blob.type });
                          await navigator.share({ files: [file], title: downloadName });
                        } catch {
                          setToast("Sharing was cancelled or is unavailable.");
                        }
                      })();
                    }}
                    onExportAgain={() => {
                      releaseDownloadUrl();
                      setProgress(null);
                      setOutputBytes(null);
                      autoDownloadedRef.current = false;
                      setPhase("idle");
                    }}
                    onClose={requestClose}
                  />
                ) : null}

                {phase === "error" && error ? (
                  <ExportError
                    title="Export failed"
                    message={error}
                    onRetry={canRender ? () => void startExport() : undefined}
                    onBackToSettings={() => {
                      setError(null);
                      setProgress(null);
                      setPhase("idle");
                    }}
                  />
                ) : null}

                {phase === "cancelled" ? (
                  <p className="text-xs text-[color:var(--export-text-secondary)]" role="status">
                    Export cancelled. Adjust settings and try again when ready.
                  </p>
                ) : null}

                {toast ? (
                  <p
                    className="rounded-lg border border-[color:var(--export-border)] bg-[color:var(--export-card)] px-3 py-2 text-xs text-[color:var(--export-text)]"
                    role="status"
                  >
                    {toast}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <DialogFooter className="safe-pb shrink-0 border-t border-[color:var(--export-border)] bg-[color:color-mix(in_srgb,var(--export-modal)_92%,transparent)] px-4 py-3 sm:px-6">
            {showRendering || phase === "downloading" ? (
              <Button variant="outline" onClick={cancelExport}>
                <X className="h-4 w-4" aria-hidden /> Cancel export
              </Button>
            ) : null}
            {phase !== "completed" && phase !== "ready" ? (
              <Button variant="outline" onClick={requestClose}>
                Close
              </Button>
            ) : null}
            {phase === "idle" || phase === "cancelled" || phase === "error" ? (
              <Button
                variant="default"
                onClick={() => void startExport()}
                disabled={!canRender}
                className="export-glow-ring"
              >
                {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {starting ? "Rendering…" : "Start export"}
              </Button>
            ) : null}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { OPEN_MISSING_MEDIA_EVENT };
