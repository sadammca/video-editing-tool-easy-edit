"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, History, Settings2 } from "lucide-react";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ASPECT_RATIO_OPTIONS,
  FRAME_RATE_OPTIONS,
  RESOLUTION_OPTIONS,
} from "@/features/projects/options";
import { useProjects } from "@/features/projects/projects-provider";
import type {
  AspectRatioId,
  FrameRate,
  ResolutionId,
  StudioProject,
} from "@/features/projects/types";
import { usePlatform } from "@/hooks/use-platform";
import { formatProjectDate, formatTimecode } from "@/lib/utilities/format";
import { computeDimensions } from "@/lib/utilities/project-validation";
import type { ExportHistoryEntry } from "@/types";
import type { CompositionFormat } from "@/types/composition";

import { InspectorField, SelectField } from "./inspector-controls";

function shortEdge(res: ResolutionId): number {
  return RESOLUTION_OPTIONS.find((item) => item.id === res)?.shortEdge ?? 1080;
}

export function ProjectSettingsDialog({
  project,
  open,
  defaultTab = "settings",
  onOpenChange,
  onSettingsApplied,
}: {
  project: StudioProject;
  open: boolean;
  defaultTab?: "settings" | "exports";
  onOpenChange: (open: boolean) => void;
  onSettingsApplied?: (updated: StudioProject) => void;
}) {
  if (!open) return null;
  return (
    <ProjectSettingsDialogInner
      key={`${project.id}-${defaultTab}`}
      project={project}
      open={open}
      defaultTab={defaultTab}
      onOpenChange={onOpenChange}
      onSettingsApplied={onSettingsApplied}
    />
  );
}

function ProjectSettingsDialogInner({
  project,
  open,
  defaultTab = "settings",
  onOpenChange,
  onSettingsApplied,
}: {
  project: StudioProject;
  open: boolean;
  defaultTab?: "settings" | "exports";
  onOpenChange: (open: boolean) => void;
  onSettingsApplied?: (updated: StudioProject) => void;
}) {
  const { service } = usePlatform();
  const { updateSettings, listExports } = useProjects();
  const [tab, setTab] = useState<"settings" | "exports">(defaultTab);
  const [name, setName] = useState(project.name);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>(project.aspectRatio);
  const [resolution, setResolution] = useState<ResolutionId>(project.resolution);
  const [fps, setFps] = useState<FrameRate>(project.fps);
  const [defaultBg, setDefaultBg] = useState(
    project.projectSettings?.defaultBackgroundColor ??
      project.composition.background.color,
  );
  const [defaultFormat, setDefaultFormat] = useState<CompositionFormat>(
    project.projectSettings?.defaultExportFormat ??
      project.composition.exportSettings.format,
  );
  const [defaultExportLocation, setDefaultExportLocation] = useState(
    project.projectSettings?.defaultExportLocation ?? "",
  );
  const [autosaveIntervalMs, setAutosaveIntervalMs] = useState<number>(
    project.projectSettings?.autosaveIntervalMs ?? 1200,
  );
  const [scaleExisting, setScaleExisting] = useState(false);
  const [exports, setExports] = useState<ExportHistoryEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listExports(project.id)
      .then((items) => {
        if (active) setExports(items);
      })
      .catch(() => {
        if (active) setExports([]);
      });
    return () => {
      active = false;
    };
  }, [listExports, project.id]);

  const previewDims = computeDimensions(aspectRatio, shortEdge(resolution));
  const dimensionsChanged =
    previewDims.width !== project.width || previewDims.height !== project.height;

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateSettings(project.id, {
        name,
        aspectRatio,
        resolution,
        fps,
        scaleExistingElements: scaleExisting,
        defaultBackgroundColor: defaultBg,
        defaultExportFormat: defaultFormat,
        defaultExportLocation: defaultExportLocation.trim() || null,
        autosaveIntervalMs,
      });
      onSettingsApplied?.(updated);
      setStatusMessage("Project settings saved safely.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to update settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Project Settings &amp; Export History</DialogTitle>
          <DialogDescription>
            Configure project defaults without discarding existing timeline content, or review local export history.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(next) => setTab(next as "settings" | "exports")}>
          <TabsList>
            <TabsTrigger value="settings" className="gap-1.5">
              <Settings2 className="h-3.5 w-3.5" aria-hidden />
              Settings
            </TabsTrigger>
            <TabsTrigger value="exports" className="gap-1.5">
              <History className="h-3.5 w-3.5" aria-hidden />
              Export history ({exports.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="settings" className="mt-4">
            <form onSubmit={saveSettings} className="space-y-4">
              <InspectorField label="Project name">
                <Input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-label="Settings project name"
                />
              </InspectorField>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <SelectField
                  label="Aspect ratio"
                  value={aspectRatio}
                  options={ASPECT_RATIO_OPTIONS.map((item) => ({
                    value: item.id,
                    label: item.label,
                  }))}
                  onChange={(value) => setAspectRatio(value as AspectRatioId)}
                />
                <SelectField
                  label="Resolution"
                  value={resolution}
                  options={RESOLUTION_OPTIONS.map((item) => ({
                    value: item.id,
                    label: item.label,
                  }))}
                  onChange={(value) => setResolution(value as ResolutionId)}
                />
                <SelectField
                  label="Frame rate"
                  value={String(fps)}
                  options={FRAME_RATE_OPTIONS.map((rate) => ({
                    value: String(rate),
                    label: `${rate} FPS`,
                  }))}
                  onChange={(value) => setFps(Number(value) as FrameRate)}
                />
              </div>

              {dimensionsChanged ? (
                <div className="space-y-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                  <div className="flex items-start gap-2 text-warning">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <div>
                      <p className="font-medium">
                        Canvas size changes from {project.width}×{project.height} to{" "}
                        {previewDims.width}×{previewDims.height}.
                      </p>
                      <p className="text-text-secondary">
                        A pre-change backup will be saved automatically. Existing clip transforms stay unchanged unless proportional scaling is checked below.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <Label htmlFor="scale-elements-switch" className="text-xs">
                      Scale existing overlay/clip X/Y positions proportionally
                    </Label>
                    <Switch
                      id="scale-elements-switch"
                      checked={scaleExisting}
                      onCheckedChange={setScaleExisting}
                    />
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <InspectorField label="Default background color">
                  <Input
                    value={defaultBg}
                    onChange={(event) => setDefaultBg(event.target.value)}
                    aria-label="Default background color"
                  />
                </InspectorField>
                <SelectField
                  label="Default export format"
                  value={defaultFormat}
                  options={[
                    { value: "mp4", label: "MP4 · H.264" },
                    { value: "mov", label: "MOV" },
                    { value: "webm", label: "WebM · VP9" },
                  ]}
                  onChange={(value) => setDefaultFormat(value as CompositionFormat)}
                />
                <SelectField
                  label="Autosave interval"
                  value={String(autosaveIntervalMs)}
                  options={[
                    { value: "600", label: "0.6 seconds" },
                    { value: "1200", label: "1.2 seconds" },
                    { value: "3000", label: "3 seconds" },
                    { value: "5000", label: "5 seconds" },
                  ]}
                  onChange={(value) => setAutosaveIntervalMs(Number(value))}
                />
              </div>

              <InspectorField label="Default export folder">
                <Input
                  value={defaultExportLocation}
                  onChange={(event) => setDefaultExportLocation(event.target.value)}
                  placeholder="Workspace Exports directory"
                  aria-label="Default export folder"
                />
              </InspectorField>

              {statusMessage ? (
                <p className="text-xs text-success">{statusMessage}</p>
              ) : null}
              {error ? (
                <p role="alert" className="text-xs text-error">
                  {error}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Close
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save settings"}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>

          <TabsContent value="exports" className="mt-4 space-y-3">
            {exports.length === 0 ? (
              <div className="rounded-md border border-border bg-surface-2 p-6 text-center text-xs text-text-muted">
                No exports recorded for this project yet. Exported files remain untouched if the project is deleted.
              </div>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {exports.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-2 p-3 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-foreground">
                          {entry.filename}
                        </span>
                        <Badge
                          variant={
                            entry.status === "completed"
                              ? "success"
                              : entry.status === "failed"
                                ? "error"
                                : "secondary"
                          }
                        >
                          {entry.status}
                        </Badge>
                        <Badge variant="outline">{entry.format.toUpperCase()}</Badge>
                      </div>
                      <p className="text-text-muted">
                        {formatProjectDate(entry.exportedAt)} · {entry.width}×{entry.height} @{" "}
                        {entry.frameRate} FPS · {formatTimecode(entry.durationMs)}
                      </p>
                      <p className="truncate font-mono text-[11px] text-text-muted" title={entry.outputPath}>
                        {entry.outputPath}
                      </p>
                      {entry.error ? (
                        <p className="text-error">{entry.error}</p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!service?.info.isDesktop || !service?.exports.openOutputLocation}
                      title={
                        service?.info.isDesktop
                          ? "Open output folder"
                          : "Opening local folders requires the desktop shell"
                      }
                      onClick={() =>
                        void service?.exports.openOutputLocation?.(entry.outputPath)
                      }
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      Open location
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
