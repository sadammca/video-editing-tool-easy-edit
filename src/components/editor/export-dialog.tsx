"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FolderOpen, Loader2, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { WaveformProgress } from "@/components/ui/waveform-progress";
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
import { validateComposition } from "@/lib/composition/validation";
import { browserRenderLoadWarning } from "@/lib/export/browser-render-args";
import { formatTimecode } from "@/lib/utilities/format";
import type { CompositionAspectRatio } from "@/types/composition";
import type { ExportCapabilities, ExportProgress } from "@/types/export";

import { InspectorField, SelectField } from "./inspector-controls";

const ASPECT_RATIO_OPTIONS: readonly {
  value: CompositionAspectRatio;
  label: string;
}[] = [
  { value: "16:9", label: "16:9 Landscape" },
  { value: "9:16", label: "9:16 Vertical" },
  { value: "1:1", label: "1:1 Square" },
  { value: "4:5", label: "4:5 Portrait" },
  { value: "4:3", label: "4:3 Classic" },
];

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
  const composition = state.composition;
  const settings = composition.exportSettings;
  const filename = buildExportFilename(project.name, settings.format);
  const configuredFolder = project.projectSettings?.defaultExportLocation?.trim();
  const defaultLocation = configuredFolder
    ? `${configuredFolder.replace(/\/+$/, "")}/${filename}`
    : workspace
      ? `${workspace.rootPath}/Exports/${filename}`
      : `Exports/${filename}`;

  const [destination, setDestination] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<ExportCapabilities | null>(null);
  const [preflight, setPreflight] = useState<ExportPreflightResult | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const stopPollingRef = useRef<(() => void) | null>(null);
  const downloadUrlRef = useRef<string | null>(null);

  const releaseDownloadUrl = () => {
    if (downloadUrlRef.current) {
      URL.revokeObjectURL(downloadUrlRef.current);
      downloadUrlRef.current = null;
    }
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
  // Formats this renderer cannot produce stay visible but disabled, with the reason.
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
    // Download the renderer while the user reviews settings so Start export is quicker.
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

  const update = (patch: Partial<typeof settings>) =>
    updateComposition((next) => ({
      ...next,
      exportSettings: { ...next.exportSettings, ...patch },
    }));

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      stopPollingRef.current?.();
      stopPollingRef.current = null;
      releaseDownloadUrl();
      setJobId(null);
      setProgress(null);
      setError(null);
      setStarting(false);
    }
    onOpenChange(next);
  };

  const chooseDestination = async () => {
    if (!service?.exports.pickDestination) {
      return;
    }
    try {
      const picked = await service.exports.pickDestination(filename, settings.format);
      if (picked) {
        setDestination(picked);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not choose an export location.",
      );
    }
  };

  const startExport = async () => {
    if (!service || !available) {
      return;
    }
    setStarting(true);
    setError(null);
    setProgress(null);
    releaseDownloadUrl();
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
        return;
      }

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
          if (next.completed) {
            setJobId(null);
            if (next.downloadUrl && downloadUrlRef.current !== next.downloadUrl) {
              downloadUrlRef.current = next.downloadUrl;
              triggerDownload(next.downloadUrl, next.outputFilename ?? filename);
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
          } else if (next.failed) {
            setJobId(null);
            setError(next.error ?? "Export failed.");
            if (recordExport) {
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The export could not start.");
    } finally {
      setStarting(false);
    }
  };

  const cancelExport = async () => {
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
  };

  const busy = Boolean(jobId);
  const validationErrors = preflight?.errors ?? syncValidation.errors;
  const validationWarnings = preflight?.warnings ?? syncValidation.warnings;
  const durationMs = preflight?.durationMs ?? syncValidation.durationMs;
  const canRender =
    available && !formatUnsupported && validationErrors.length === 0 && !busy && !starting;
  const loadWarning =
    available && service?.info.isBrowser
      ? browserRenderLoadWarning(outputDimensions.width, outputDimensions.height, durationMs)
      : null;
  const downloadUrl = progress?.completed ? (progress.downloadUrl ?? null) : null;
  const downloadName = progress?.outputFilename ?? filename;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl" aria-describedby="export-description">
        <DialogHeader>
          <DialogTitle>Export video</DialogTitle>
          <DialogDescription id="export-description">
            Validate the complete composition and render it locally. Nothing is uploaded.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Format"
            value={settings.format}
            options={formatOptions}
            onChange={(format) => update({ format })}
          />
          <SelectField
            label="Resolution"
            value={settings.resolution}
            options={[
              { value: "720p", label: "720p" },
              { value: "1080p", label: "1080p" },
              { value: "1440p", label: "1440p" },
              { value: "4k", label: "4K" },
            ]}
            onChange={(resolution) => update({ resolution })}
          />
          <SelectField
            label="Aspect ratio"
            value={settings.aspectRatio}
            options={ASPECT_RATIO_OPTIONS}
            onChange={(aspectRatio) => update({ aspectRatio })}
          />
          <SelectField
            label="Frame rate"
            value={String(settings.frameRate)}
            options={[24, 25, 30, 50, 60].map((rate) => ({
              value: String(rate),
              label: `${rate} FPS`,
            }))}
            onChange={(value) =>
              update({ frameRate: Number(value) as typeof settings.frameRate })
            }
          />
          <SelectField
            label="Quality"
            value={settings.quality}
            options={[
              { value: "low", label: "Low" },
              { value: "medium", label: "Medium" },
              { value: "high", label: "High" },
              { value: "custom", label: "Custom bitrate" },
            ]}
            onChange={(quality) => update({ quality })}
          />
          {settings.quality === "custom" ? (
            <InspectorField label="Custom bitrate (kbps)">
              <Input
                type="number"
                min={100}
                value={settings.bitrateKbps ?? 6000}
                onChange={(event) => update({ bitrateKbps: Number(event.target.value) })}
                aria-label="Custom export bitrate"
              />
            </InspectorField>
          ) : null}
          <div className="rounded-md border border-border bg-surface-2 p-3 text-xs sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-text-secondary">Output</p>
              {service?.exports.pickDestination ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => void chooseDestination()}
                  disabled={busy}
                >
                  <FolderOpen className="h-3 w-3" aria-hidden /> Choose location
                </Button>
              ) : null}
            </div>
            <p className="mt-1 font-mono text-[11px] text-foreground">{filename}</p>
            <p className="mt-0.5 truncate font-mono text-[10px] text-text-muted" title={effectiveLocation}>
              Location: {effectiveLocation}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              Duration {formatTimecode(durationMs)} · {outputDimensions.width}×
              {outputDimensions.height} @ {settings.frameRate} FPS
            </p>
          </div>
        </div>

        {!available ? (
          <div
            className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-warning"
            role="status"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <p className="font-medium">Native renderer unavailable</p>
              <p className="mt-0.5 text-text-secondary">
                {capabilities?.reason ??
                  "Export requires the Tauri desktop runtime with FFmpeg installed. This build validates the project and compiles the render plan without faking a rendered file."}
              </p>
            </div>
          </div>
        ) : null}

        {available && formatUnsupported ? (
          <div
            className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-warning"
            role="status"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p>
              This project is set to {settings.format.toUpperCase()}, which this renderer cannot
              produce. Choose another format to export.
            </p>
          </div>
        ) : null}

        {available && capabilities?.reason ? (
          <p className="text-[11px] text-text-muted">{capabilities.reason}</p>
        ) : null}

        {loadWarning ? (
          <div
            className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-warning"
            role="status"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p>{loadWarning}</p>
          </div>
        ) : null}

        <div className="rounded-md border border-border bg-surface-2 p-3 text-xs">
          <p className="font-medium text-text-secondary">Project validation</p>
          {validationErrors.length === 0 ? (
            <p className="mt-1 flex items-center gap-1 text-success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> No blocking problems found.
            </p>
          ) : (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-error">
              {validationErrors.slice(0, 8).map((issue) => (
                <li key={`${issue.code}-${issue.clipId ?? issue.message}`}>{issue.message}</li>
              ))}
            </ul>
          )}
          {validationWarnings.slice(0, 4).map((issue) => (
            <p key={issue.code} className="mt-1 text-warning">
              {issue.message}
            </p>
          ))}
        </div>

        {progress ? (
          <div className="space-y-1.5 rounded-md border border-border p-3 text-xs" role="status">
            <div className="flex items-center justify-between">
              <span className="font-medium">{progress.stage}</span>
              <span className="font-mono">
                {progress.percent === null
                  ? "Working…"
                  : `${Math.round(progress.percent)}%`}
                {progress.etaSeconds !== null && progress.etaSeconds !== undefined
                  ? ` · ~${progress.etaSeconds}s left`
                  : ""}
              </span>
            </div>
            {!progress.failed ? (
              <WaveformProgress
                percent={progress.completed ? 100 : progress.percent}
                label={progress.stage}
              />
            ) : null}
            {progress.completed ? (
              <p className="flex items-center gap-1 text-success">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                {progress.outputPath
                  ? `Saved to ${progress.outputPath}`
                  : progress.downloadUrl
                    ? `Rendered ${downloadName}`
                    : `Saved to ${effectiveLocation}`}
              </p>
            ) : null}
            {progress.message ? (
              <p className="text-text-muted">{progress.message}</p>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-error"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}

        <DialogFooter>
          {busy ? (
            <Button variant="outline" onClick={() => void cancelExport()}>
              <X className="h-4 w-4" aria-hidden /> Cancel export
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Close
          </Button>
          {downloadUrl ? (
            <Button onClick={() => triggerDownload(downloadUrl, downloadName)}>
              <Download className="h-4 w-4" aria-hidden /> Download {downloadName}
            </Button>
          ) : null}
          <Button
            variant={downloadUrl ? "outline" : "default"}
            onClick={() => void startExport()}
            disabled={!canRender}
          >
            {starting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {busy ? "Rendering…" : "Start export"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
