"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Film, Loader2, Upload, X } from "lucide-react";

import { InspectorField, SelectField, SliderField } from "@/components/editor/inspector-controls";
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
import {
  createBatchItemsFromFiles,
  listWatermarkPresets,
  runBatchWatermarkJob,
} from "@/features/watermark";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import { formatFileSize } from "@/lib/utilities/format";
import type { MediaReference } from "@/types";
import type {
  BatchWatermarkFileItem,
  BatchWatermarkSummary,
  WatermarkAlignment,
  WatermarkPreset,
} from "@/types/watermark";

const ALIGNMENTS: readonly { value: WatermarkAlignment; label: string }[] = [
  { value: "top-left", label: "Top Left" },
  { value: "top-center", label: "Top Center" },
  { value: "top-right", label: "Top Right" },
  { value: "center", label: "Center" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "bottom-center", label: "Bottom Center" },
  { value: "bottom-right", label: "Bottom Right" },
];

function defaultBatchPreset(): WatermarkPreset {
  const now = new Date().toISOString();
  return {
    id: "batch-default",
    name: "Quick Text Watermark",
    watermarkKind: "text",
    mediaId: null,
    text: "© Easy Editing",
    fontFamily: "Inter",
    fontSize: 36,
    fontWeight: "600",
    color: "#ffffff",
    align: "center",
    textBackgroundColor: null,
    textBackgroundOpacity: 60,
    textOutlineColor: "#000000",
    textOutlineWidth: 0,
    alignment: "bottom-right",
    positionMode: "preset",
    marginX: 4,
    marginY: 4,
    widthPercent: 26,
    heightPercent: 10,
    preserveAspectRatio: true,
    blendMode: "normal",
    applyToEntireVideo: true,
    defaultDurationMs: 5000,
    transform: {
      x: 0,
      y: 0,
      scale: 100,
      rotation: 0,
      opacity: 80,
      flipX: false,
      flipY: false,
      fit: "contain",
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function BatchWatermarkDialog({
  open,
  onOpenChange,
  mediaItems = [],
  initialPresets,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mediaItems?: MediaReference[];
  initialPresets?: WatermarkPreset[];
}) {
  const { service } = usePlatform();
  const { workspace } = useWorkspace();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [presets, setPresets] = useState<WatermarkPreset[]>(initialPresets ?? []);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPresets?.[0]?.id ?? "");
  const [alignment, setAlignment] = useState<WatermarkAlignment>("bottom-right");
  const [scale, setScale] = useState(100);
  const [opacity, setOpacity] = useState(80);
  const [format, setFormat] = useState<"mp4" | "mov" | "webm">("mp4");
  const [outputDir, setOutputDir] = useState<string>("");
  const [items, setItems] = useState<BatchWatermarkFileItem[]>([]);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<BatchWatermarkSummary | null>(null);

  const defaultDir = workspace ? `${workspace.rootPath}/Exports/Batch` : "Exports/Batch";
  const effectiveOutputDir = outputDir.trim() || defaultDir;
  const available = Boolean(
    service?.exports.isAvailable() && !service.exports.compositionOnly,
  );

  useEffect(() => {
    if (!open || initialPresets || !service || !workspace) return;
    void listWatermarkPresets(service.files, workspace.rootPath).then((list) => {
      setPresets(list);
      if (list[0]) {
        setSelectedPresetId(list[0].id);
      }
    });
  }, [initialPresets, open, service, workspace]);

  const activePreset = useMemo(() => {
    const base =
      presets.find((item) => item.id === selectedPresetId) ?? defaultBatchPreset();
    return {
      ...base,
      alignment,
      positionMode: "preset" as const,
      transform: { ...base.transform, scale, opacity },
    };
  }, [alignment, opacity, presets, scale, selectedPresetId]);

  const selectPreset = (id: string) => {
    setSelectedPresetId(id);
    const found = presets.find((item) => item.id === id);
    if (found) {
      setAlignment(found.alignment);
      setScale(found.transform.scale);
      setOpacity(found.transform.opacity);
    }
  };

  const handleFilesSelected = (files: File[]) => {
    if (files.length === 0) return;
    setItems(createBatchItemsFromFiles(files));
    setSummary(null);
  };

  const startBatch = async () => {
    if (!service || items.length === 0 || running) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setSummary(null);

    const watermarkMedia = activePreset.mediaId
      ? (mediaItems.find((m) => m.id === activePreset.mediaId) ?? null)
      : null;

    const result = await runBatchWatermarkJob({
      items,
      config: {
        preset: activePreset,
        outputDirectory: effectiveOutputDir,
        format,
      },
      exports: service.exports,
      watermarkMedia,
      workspaceRoot: workspace?.rootPath,
      signal: controller.signal,
      onItemUpdate: (updated) => {
        setItems((prev) =>
          prev.map((entry) => (entry.id === updated.id ? updated : entry)),
        );
      },
    });
    setSummary(result);
    setRunning(false);
    abortRef.current = null;
  };

  const cancelBatch = () => {
    abortRef.current?.abort();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" aria-describedby="batch-wm-description">
        <DialogHeader>
          <DialogTitle>Batch Watermark Videos</DialogTitle>
          <DialogDescription id="batch-wm-description">
            Apply a saved watermark preset locally across multiple video files using the shared FFmpeg renderer.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Watermark preset"
              value={selectedPresetId || "__default__"}
              options={[
                ...(presets.length === 0
                  ? [{ value: "__default__", label: "Quick Text Watermark" }]
                  : []),
                ...presets.map((p) => ({ value: p.id, label: `${p.name} (${p.watermarkKind})` })),
              ]}
              onChange={(value) => {
                if (value !== "__default__") selectPreset(value);
              }}
            />
            <SelectField
              label="Position"
              value={alignment}
              options={ALIGNMENTS}
              onChange={setAlignment}
            />
            <SliderField
              label="Size scale"
              value={scale}
              min={10}
              max={300}
              suffix="%"
              onChange={setScale}
            />
            <SliderField
              label="Opacity"
              value={opacity}
              min={0}
              max={100}
              suffix="%"
              onChange={setOpacity}
            />
            <SelectField
              label="Output format"
              value={format}
              options={[
                { value: "mp4", label: "MP4" },
                { value: "mov", label: "MOV" },
                { value: "webm", label: "WebM" },
              ]}
              onChange={setFormat}
            />
            <InspectorField label="Output directory" htmlFor="batch-output-dir">
              <Input
                id="batch-output-dir"
                value={outputDir}
                placeholder={defaultDir}
                onChange={(event) => setOutputDir(event.target.value)}
                aria-label="Batch output directory"
              />
            </InspectorField>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={running}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden /> Select local videos
            </Button>
            <span className="text-xs text-text-muted">
              {items.length} file{items.length === 1 ? "" : "s"} queued
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp4,.mov,.webm,.mkv,.avi,.m4v"
              multiple
              className="hidden"
              aria-label="Select local videos for batch watermarking"
              onChange={(event) =>
                handleFilesSelected(Array.from(event.target.files ?? []))
              }
            />
          </div>

          {items.length > 0 ? (
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border border-border bg-surface-2 p-2">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded border border-border/60 bg-surface-1 px-2.5 py-1.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Film className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.name}</p>
                      <p className="text-[10px] text-text-muted">
                        {formatFileSize(item.sizeBytes)}
                        {item.error ? ` · ${item.error}` : ""}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={
                      item.status === "completed"
                        ? "success"
                        : item.status === "failed" || item.status === "cancelled"
                          ? "warning"
                          : "default"
                    }
                  >
                    {item.status === "rendering" && item.percent !== null
                      ? `${Math.round(item.percent)}%`
                      : item.status}
                  </Badge>
                </div>
              ))}
            </div>
          ) : null}

          {!available ? (
            <div
              className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-warning"
              role="status"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div>
                <p className="font-medium">Desktop FFmpeg runtime required</p>
                <p className="mt-0.5 text-text-secondary">
                  Batch video encoding requires the Tauri desktop app with FFmpeg installed. You can prepare presets and validate queues here; no rendered files are faked.
                </p>
              </div>
            </div>
          ) : null}

          {summary ? (
            <div
              className="flex items-center gap-2 rounded-md border border-border bg-surface-2 p-2.5 text-xs"
              role="status"
            >
              <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
              <span>
                Finished: {summary.completed} completed, {summary.failed} failed,{" "}
                {summary.cancelled} cancelled.
              </span>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          {running ? (
            <Button variant="outline" onClick={cancelBatch}>
              <X className="h-4 w-4" aria-hidden /> Cancel batch
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            onClick={() => void startBatch()}
            disabled={!available || items.length === 0 || running}
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Start batch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
