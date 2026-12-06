"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookmarkPlus,
  Copy,
  Eye,
  EyeOff,
  Film,
  ImagePlus,
  Lock,
  LockOpen,
  Minus,
  Plus,
  Stamp,
  Trash2,
  Type,
  Upload,
} from "lucide-react";

import {
  InspectorField,
  SelectField,
  SliderField,
} from "@/components/editor/inspector-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useProjects } from "@/features/projects/projects-provider";
import type { StudioProject } from "@/features/projects/types";
import { useEditor } from "@/features/video-editor/editor-store";
import {
  addWatermarkFromPreset,
  applyPresetToWatermarkClip,
  createWatermarkPresetFromClip,
  deleteWatermarkPreset,
  duplicateWatermarkPreset,
  listWatermarkPresets,
  saveWatermarkPreset,
} from "@/features/watermark";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import { MIN_CLIP_DURATION_MS } from "@/lib/composition/defaults";
import {
  addWatermarkClip,
  duplicateClip,
  removeClip,
  sortedClips,
  timelineDurationMs,
  updateClip,
} from "@/lib/composition/timeline";
import {
  SAFE_WATERMARK_FONTS,
  isSupportedWatermarkImageExtension,
} from "@/lib/composition/watermark";
import { importProjectMediaFiles } from "@/lib/media/project-media-import";
import { formatTimecode } from "@/lib/utilities/format";
import type { MediaReference } from "@/types";
import type {
  TextAlign,
  TextWeight,
  WatermarkClip,
} from "@/types/composition";
import type {
  WatermarkAlignment,
  WatermarkBlendMode,
  WatermarkKind,
  WatermarkPositionMode,
  WatermarkPreset,
} from "@/types/watermark";

import { BatchWatermarkDialog } from "./batch-watermark-dialog";

const WATERMARK_ALIGNMENTS: readonly { value: WatermarkAlignment; label: string }[] = [
  { value: "top-left", label: "Top Left" },
  { value: "top-center", label: "Top Center" },
  { value: "top-right", label: "Top Right" },
  { value: "center", label: "Center" },
  { value: "bottom-left", label: "Bottom Left" },
  { value: "bottom-center", label: "Bottom Center" },
  { value: "bottom-right", label: "Bottom Right" },
];

const BLEND_MODES: readonly { value: WatermarkBlendMode; label: string }[] = [
  { value: "normal", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
];

const FONT_WEIGHTS: readonly { value: TextWeight; label: string }[] = [
  { value: "300", label: "Light" },
  { value: "400", label: "Regular" },
  { value: "500", label: "Medium" },
  { value: "600", label: "Semi bold" },
  { value: "700", label: "Bold" },
];

const TEXT_ALIGNMENTS: { value: TextAlign; label: string; icon: typeof AlignLeft }[] = [
  { value: "left", label: "Align left", icon: AlignLeft },
  { value: "center", label: "Align center", icon: AlignCenter },
  { value: "right", label: "Align right", icon: AlignRight },
];

export function WatermarkInspector({ project }: { project: StudioProject }) {
  const { service } = usePlatform();
  const { workspace } = useWorkspace();
  const { saveProject } = useProjects();
  const { state, updateComposition, dispatch, selectedClip } = useEditor();
  const composition = state.composition;

  const track = composition.tracks.find((item) => item.kind === "watermark") ?? null;
  const watermarks = track
    ? sortedClips(track)
        .filter((clip): clip is WatermarkClip => clip.type === "watermark")
        .sort((a, b) => a.layerOrder - b.layerOrder)
    : [];
  const selected =
    selectedClip?.type === "watermark" ? (selectedClip as WatermarkClip) : null;

  const eligibleImages = project.mediaItems.filter(
    (item) => item.kind === "image" && isSupportedWatermarkImageExtension(item.extension),
  );

  const [presets, setPresets] = useState<WatermarkPreset[]>([]);
  const [presetName, setPresetName] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [presetMessage, setPresetMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importTargetKindRef = useRef<WatermarkKind>("image");

  useEffect(() => {
    if (!service || !workspace) return;
    let active = true;
    void listWatermarkPresets(service.files, workspace.rootPath).then((list) => {
      if (active) {
        setPresets(list);
        if (list[0] && !selectedPresetId) {
          setSelectedPresetId(list[0].id);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [selectedPresetId, service, workspace]);

  const update = (patch: Partial<WatermarkClip>, coalesceKey?: string) => {
    if (!selected) return;
    updateComposition(
      (next) => updateClip<WatermarkClip>(next, selected.id, patch),
      coalesceKey,
    );
  };

  const addWatermark = (kind: WatermarkKind, media?: MediaReference) => {
    if (!track) return;
    const chosen = media ?? (kind === "text" ? undefined : eligibleImages[0]);
    const outcome = addWatermarkClip(composition, {
      trackId: track.id,
      watermarkKind: kind,
      mediaId: chosen?.id ?? null,
      label: chosen ? chosen.name : kind === "text" ? "Text Watermark" : kind === "logo" ? "Logo Watermark" : "Image Watermark",
    });
    updateComposition(() => outcome.composition);
    dispatch({
      type: "SELECT_CLIP",
      trackId: outcome.clip.trackId,
      clipId: outcome.clip.id,
    });
  };

  const triggerImport = (kind: WatermarkKind) => {
    importTargetKindRef.current = kind;
    fileInputRef.current?.click();
  };

  const handleImportFile = async (files: File[]) => {
    const file = files[0];
    if (!file || !service || !workspace) return;
    setImporting(true);
    setImportError(null);
    try {
      const outcome = await importProjectMediaFiles({
        files: [file],
        service,
        workspaceRoot: workspace.rootPath,
        project,
        composition,
        saveProject,
      });
      const ref =
        outcome.imported[0]?.reference ??
        project.mediaItems.find((item) => item.id === outcome.skipped[0]?.duplicateOf);
      if (ref) {
        if (!isSupportedWatermarkImageExtension(ref.extension)) {
          setImportError(
            `".${ref.extension}" is not supported for watermarks. Use PNG, JPG, JPEG, or WebP.`,
          );
          return;
        }
        if (selected && selected.watermarkKind !== "text") {
          update({ mediaId: ref.id, label: ref.name });
        } else {
          addWatermark(importTargetKindRef.current, ref);
        }
      } else if (outcome.failed[0]) {
        setImportError(outcome.failed[0].message);
      }
    } catch (cause) {
      setImportError(cause instanceof Error ? cause.message : "Watermark import failed.");
    } finally {
      setImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleSavePreset = async () => {
    if (!selected || !service || !workspace) return;
    const preset = createWatermarkPresetFromClip(
      selected,
      presetName || selected.label,
    );
    const next = await saveWatermarkPreset(service.files, workspace.rootPath, preset);
    setPresets(next);
    setSelectedPresetId(preset.id);
    setPresetName("");
    setPresetMessage(`Saved preset "${preset.name}".`);
  };

  const handleApplyPreset = (preset: WatermarkPreset) => {
    if (!track) return;
    if (selected) {
      updateComposition((next) =>
        applyPresetToWatermarkClip(next, selected.id, preset),
      );
      setPresetMessage(`Applied "${preset.name}" to ${selected.label}.`);
    } else {
      const outcome = addWatermarkFromPreset(composition, preset, track.id);
      updateComposition(() => outcome.composition);
      dispatch({
        type: "SELECT_CLIP",
        trackId: outcome.clip.trackId,
        clipId: outcome.clip.id,
      });
      setPresetMessage(`Added watermark from "${preset.name}".`);
    }
  };

  const handleDuplicatePreset = async () => {
    if (!selectedPresetId || !service || !workspace) return;
    const result = await duplicateWatermarkPreset(
      service.files,
      workspace.rootPath,
      selectedPresetId,
    );
    setPresets(result.presets);
    if (result.duplicated) {
      setSelectedPresetId(result.duplicated.id);
      setPresetMessage(`Duplicated preset "${result.duplicated.name}".`);
    }
  };

  const handleDeletePreset = async () => {
    if (!selectedPresetId || !service || !workspace) return;
    const next = await deleteWatermarkPreset(
      service.files,
      workspace.rootPath,
      selectedPresetId,
    );
    setPresets(next);
    setSelectedPresetId(next[0]?.id ?? "");
    setPresetMessage("Deleted watermark preset.");
  };

  const totalTimeline = Math.max(30_000, timelineDurationMs(composition));

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
          Add watermark
        </p>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => addWatermark("image")}>
            <ImagePlus className="h-3.5 w-3.5" aria-hidden /> Image
          </Button>
          <Button size="sm" variant="outline" onClick={() => addWatermark("logo")}>
            <Stamp className="h-3.5 w-3.5" aria-hidden /> Logo
          </Button>
          <Button size="sm" onClick={() => addWatermark("text")}>
            <Type className="h-3.5 w-3.5" aria-hidden /> Text
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setBatchOpen(true)}
            title="Apply watermark preset across multiple videos"
          >
            <Film className="h-3.5 w-3.5" aria-hidden /> Batch…
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          className="hidden"
          aria-label="Import watermark image"
          onChange={(event) => void handleImportFile(Array.from(event.target.files ?? []))}
        />
        {importError ? (
          <p role="alert" className="text-[11px] text-error">
            {importError}
          </p>
        ) : null}
      </div>

      {/* Watermark layers */}
      <div className="space-y-1.5 rounded-md border border-border p-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
            Watermark layers ({watermarks.length})
          </p>
        </div>
        {watermarks.length === 0 ? (
          <p className="text-[11px] text-text-muted">
            No watermarks yet. Add an image, logo, or text watermark above.
          </p>
        ) : (
          <div className="space-y-1">
            {watermarks.map((item) => {
              const active = selected?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={
                    "flex items-center justify-between gap-1 rounded border px-2 py-1 text-xs " +
                    (active
                      ? "border-primary bg-primary/10"
                      : "border-border/70 bg-surface-2")
                  }
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left font-medium"
                    onClick={() =>
                      dispatch({
                        type: "SELECT_CLIP",
                        trackId: item.trackId,
                        clipId: item.id,
                      })
                    }
                  >
                    {item.label}
                  </button>
                  <span className="text-[10px] uppercase text-text-muted">
                    {item.watermarkKind}
                  </span>
                  <button
                    type="button"
                    aria-label={`${item.visible ? "Hide" : "Show"} ${item.label}`}
                    onClick={() =>
                      updateComposition((next) =>
                        updateClip<WatermarkClip>(next, item.id, {
                          visible: !item.visible,
                        }),
                      )
                    }
                    className="rounded p-0.5 text-text-muted hover:text-foreground"
                  >
                    {item.visible ? (
                      <Eye className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`${item.locked ? "Unlock" : "Lock"} ${item.label}`}
                    onClick={() =>
                      updateComposition((next) =>
                        updateClip<WatermarkClip>(next, item.id, {
                          locked: !item.locked,
                        }),
                      )
                    }
                    className="rounded p-0.5 text-text-muted hover:text-foreground"
                  >
                    {item.locked ? (
                      <Lock className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <LockOpen className="h-3.5 w-3.5" aria-hidden />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Presets */}
      <div className="space-y-2 rounded-md border border-border p-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
          Presets
        </p>
        {presets.length > 0 ? (
          <div className="space-y-1.5">
            <select
              value={selectedPresetId}
              onChange={(event) => setSelectedPresetId(event.target.value)}
              className="h-8 w-full rounded-md border border-input bg-surface-2 px-2 text-xs text-foreground"
              aria-label="Watermark presets"
            >
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} ({preset.watermarkKind})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedPresetId}
                onClick={() => {
                  const found = presets.find((p) => p.id === selectedPresetId);
                  if (found) handleApplyPreset(found);
                }}
              >
                Apply preset
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedPresetId}
                onClick={() => void handleDuplicatePreset()}
              >
                <Copy className="h-3 w-3" aria-hidden /> Duplicate
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!selectedPresetId}
                onClick={() => void handleDeletePreset()}
                aria-label="Delete preset"
              >
                <Trash2 className="h-3 w-3" aria-hidden />
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-text-muted">
            No saved presets yet. Configure a watermark and save it locally.
          </p>
        )}
        {selected ? (
          <div className="flex gap-1 pt-1">
            <Input
              value={presetName}
              onChange={(event) => setPresetName(event.target.value)}
              placeholder="Preset name"
              aria-label="New preset name"
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleSavePreset()}
              aria-label="Save watermark preset"
            >
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden /> Save
            </Button>
          </div>
        ) : null}
        {presetMessage ? (
          <p role="status" className="text-[10px] text-text-muted">
            {presetMessage}
          </p>
        ) : null}
      </div>

      {/* Selected watermark properties */}
      {selected ? (
        <div className="space-y-4">
          {/* General */}
          <div className="space-y-2.5 rounded-md border border-border p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              General
            </p>
            <InspectorField label="Watermark name" htmlFor="wm-name">
              <Input
                id="wm-name"
                value={selected.label}
                onChange={(event) => update({ label: event.target.value || "Watermark" })}
                aria-label="Watermark name"
              />
            </InspectorField>
            <SelectField
              label="Watermark type"
              value={selected.watermarkKind}
              options={[
                { value: "image", label: "Image" },
                { value: "logo", label: "Logo" },
                { value: "text", label: "Text" },
              ]}
              onChange={(watermarkKind) => update({ watermarkKind })}
            />
            {selected.watermarkKind === "text" ? (
              <InspectorField label="Watermark text">
                <Textarea
                  value={selected.text}
                  onChange={(event) => update({ text: event.target.value })}
                  aria-label="Watermark text"
                  rows={2}
                />
              </InspectorField>
            ) : (
              <div className="space-y-2">
                <InspectorField label="Watermark image">
                  <select
                    value={selected.mediaId ?? ""}
                    onChange={(event) =>
                      update({ mediaId: event.target.value || null })
                    }
                    className="h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-xs text-foreground"
                    aria-label="Watermark image source"
                  >
                    <option value="">
                      {eligibleImages.length === 0
                        ? "No PNG/JPG/WebP imported"
                        : "Choose image or logo"}
                    </option>
                    {eligibleImages.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                        {item.availability === "missing" ? " (missing)" : ""}
                      </option>
                    ))}
                  </select>
                </InspectorField>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={importing}
                  onClick={() => triggerImport(selected.watermarkKind)}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden />
                  {importing ? "Importing…" : "Import image / logo"}
                </Button>
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Visible</span>
              <Switch
                checked={selected.visible}
                onCheckedChange={(visible) => update({ visible })}
                aria-label="Watermark visibility"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Locked</span>
              <Switch
                checked={selected.locked}
                onCheckedChange={(locked) => update({ locked })}
                aria-label="Lock watermark"
              />
            </div>
          </div>

          {/* Position */}
          <div className="space-y-2.5 rounded-md border border-border p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Position
            </p>
            <SelectField
              label="Position mode"
              value={selected.positionMode}
              options={[
                { value: "preset", label: "Predefined alignment" },
                { value: "custom", label: "Custom X/Y coordinates" },
              ]}
              onChange={(positionMode: WatermarkPositionMode) =>
                update({ positionMode })
              }
            />
            {selected.positionMode === "preset" ? (
              <>
                <SelectField
                  label="Alignment"
                  value={selected.alignment}
                  options={WATERMARK_ALIGNMENTS}
                  onChange={(alignment) => update({ alignment })}
                />
                <SliderField
                  label="Horizontal margin"
                  value={selected.marginX}
                  min={0}
                  max={45}
                  suffix="%"
                  onChange={(marginX) =>
                    update({ marginX }, `wm-${selected.id}-mx`)
                  }
                />
                <SliderField
                  label="Vertical margin"
                  value={selected.marginY}
                  min={0}
                  max={45}
                  suffix="%"
                  onChange={(marginY) =>
                    update({ marginY }, `wm-${selected.id}-my`)
                  }
                />
              </>
            ) : null}
          </div>

          {/* Transform */}
          <div className="space-y-2.5 rounded-md border border-border p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Transform
            </p>
            <SliderField
              label="Position X"
              value={selected.transform.x}
              min={-95}
              max={95}
              step={0.5}
              suffix="%"
              onChange={(x) =>
                update(
                  { transform: { ...selected.transform, x } },
                  `wm-${selected.id}-x`,
                )
              }
            />
            <SliderField
              label="Position Y"
              value={selected.transform.y}
              min={-95}
              max={95}
              step={0.5}
              suffix="%"
              onChange={(y) =>
                update(
                  { transform: { ...selected.transform, y } },
                  `wm-${selected.id}-y`,
                )
              }
            />
            <SliderField
              label="Width"
              value={selected.widthPercent}
              min={2}
              max={100}
              suffix="%"
              onChange={(widthPercent) =>
                update({ widthPercent }, `wm-${selected.id}-w`)
              }
            />
            {!selected.preserveAspectRatio ? (
              <SliderField
                label="Height"
                value={selected.heightPercent}
                min={2}
                max={100}
                suffix="%"
                onChange={(heightPercent) =>
                  update({ heightPercent }, `wm-${selected.id}-h`)
                }
              />
            ) : null}
            <SliderField
              label="Scale"
              value={selected.transform.scale}
              min={10}
              max={400}
              suffix="%"
              onChange={(scale) =>
                update(
                  { transform: { ...selected.transform, scale } },
                  `wm-${selected.id}-scale`,
                )
              }
            />
            <SliderField
              label="Rotation"
              value={selected.transform.rotation}
              min={-180}
              max={180}
              suffix="°"
              onChange={(rotation) =>
                update(
                  { transform: { ...selected.transform, rotation } },
                  `wm-${selected.id}-rot`,
                )
              }
            />
          </div>

          {/* Appearance */}
          <div className="space-y-2.5 rounded-md border border-border p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Appearance
            </p>
            <SliderField
              label="Opacity"
              value={selected.transform.opacity}
              min={0}
              max={100}
              suffix="%"
              onChange={(opacity) =>
                update(
                  { transform: { ...selected.transform, opacity } },
                  `wm-${selected.id}-opacity`,
                )
              }
            />
            <SelectField
              label="Blend mode"
              value={selected.blendMode}
              options={BLEND_MODES}
              onChange={(blendMode) => update({ blendMode })}
            />
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Preserve aspect ratio</span>
              <Switch
                checked={selected.preserveAspectRatio}
                onCheckedChange={(preserveAspectRatio) =>
                  update({ preserveAspectRatio })
                }
                aria-label="Preserve watermark aspect ratio"
              />
            </div>

            {selected.watermarkKind === "text" ? (
              <div className="space-y-2.5 border-t border-border pt-2">
                <SelectField
                  label="Font family"
                  value={selected.fontFamily}
                  options={SAFE_WATERMARK_FONTS.map((f) => ({ value: f, label: f }))}
                  onChange={(fontFamily) => update({ fontFamily })}
                />
                <SliderField
                  label="Font size"
                  value={selected.fontSize}
                  min={8}
                  max={240}
                  suffix="px"
                  onChange={(fontSize) =>
                    update({ fontSize }, `wm-${selected.id}-fontsize`)
                  }
                />
                <SelectField
                  label="Font weight"
                  value={selected.fontWeight}
                  options={FONT_WEIGHTS}
                  onChange={(fontWeight) => update({ fontWeight })}
                />
                <div className="flex gap-1" role="group" aria-label="Watermark text alignment">
                  {TEXT_ALIGNMENTS.map(({ value, icon: Icon, label }) => (
                    <Button
                      key={value}
                      type="button"
                      size="icon"
                      variant={selected.align === value ? "default" : "outline"}
                      aria-label={label}
                      aria-pressed={selected.align === value}
                      onClick={() => update({ align: value })}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </Button>
                  ))}
                </div>
                <InspectorField label="Text color" htmlFor="wm-text-color">
                  <input
                    id="wm-text-color"
                    type="color"
                    value={selected.color}
                    onChange={(event) => update({ color: event.target.value })}
                    className="h-8 w-full cursor-pointer rounded-md border border-input bg-surface-2"
                    aria-label="Watermark text color"
                  />
                </InspectorField>
                <div className="flex items-center justify-between text-xs text-text-secondary">
                  <span>Text background</span>
                  <Switch
                    checked={Boolean(selected.textBackgroundColor)}
                    onCheckedChange={(enabled) =>
                      update({
                        textBackgroundColor: enabled ? "#000000" : null,
                      })
                    }
                    aria-label="Enable watermark text background"
                  />
                </div>
                {selected.textBackgroundColor ? (
                  <>
                    <InspectorField label="Background color" htmlFor="wm-bg-color">
                      <input
                        id="wm-bg-color"
                        type="color"
                        value={selected.textBackgroundColor}
                        onChange={(event) =>
                          update({ textBackgroundColor: event.target.value })
                        }
                        className="h-8 w-full cursor-pointer rounded-md border border-input bg-surface-2"
                        aria-label="Watermark background color"
                      />
                    </InspectorField>
                    <SliderField
                      label="Background opacity"
                      value={selected.textBackgroundOpacity}
                      min={0}
                      max={100}
                      suffix="%"
                      onChange={(textBackgroundOpacity) =>
                        update({ textBackgroundOpacity }, `wm-${selected.id}-bgop`)
                      }
                    />
                  </>
                ) : null}
                <SliderField
                  label="Outline width"
                  value={selected.textOutlineWidth}
                  min={0}
                  max={12}
                  suffix="px"
                  onChange={(textOutlineWidth) =>
                    update({ textOutlineWidth }, `wm-${selected.id}-outline`)
                  }
                />
              </div>
            ) : null}
          </div>

          {/* Timing */}
          <div className="space-y-2.5 rounded-md border border-border p-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              Timing
            </p>
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Apply to entire video</span>
              <Switch
                checked={selected.applyToEntireVideo}
                onCheckedChange={(applyToEntireVideo) =>
                  update({ applyToEntireVideo })
                }
                aria-label="Apply watermark to entire video"
              />
            </div>
            {!selected.applyToEntireVideo ? (
              <>
                <SliderField
                  label="Start time"
                  value={selected.startMs}
                  min={0}
                  max={totalTimeline}
                  step={100}
                  suffix="ms"
                  onChange={(startMs) =>
                    update({ startMs }, `wm-${selected.id}-start`)
                  }
                />
                <SliderField
                  label="Display duration"
                  value={selected.durationMs}
                  min={MIN_CLIP_DURATION_MS}
                  max={totalTimeline}
                  step={100}
                  suffix="ms"
                  onChange={(durationMs) =>
                    update({ durationMs }, `wm-${selected.id}-dur`)
                  }
                />
                <p className="font-mono text-[10px] text-text-muted">
                  Ends at {formatTimecode(selected.startMs + selected.durationMs)}
                </p>
              </>
            ) : null}
            <div className="flex flex-wrap gap-1 pt-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  update({ layerOrder: Math.max(1, selected.layerOrder - 1) })
                }
              >
                <Minus className="h-3 w-3" aria-hidden /> Layer down
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => update({ layerOrder: selected.layerOrder + 1 })}
              >
                <Plus className="h-3 w-3" aria-hidden /> Layer up
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const outcome = duplicateClip(composition, selected.id);
                  if (outcome.clip) {
                    updateComposition(() => outcome.composition);
                    dispatch({
                      type: "SELECT_CLIP",
                      trackId: outcome.clip.trackId,
                      clipId: outcome.clip.id,
                    });
                  }
                }}
              >
                <Copy className="h-3 w-3" aria-hidden /> Duplicate
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  updateComposition((next) =>
                    removeClip(next, selected.id, {
                      ripple: state.rippleDeleteEnabled,
                    }),
                  );
                  dispatch({ type: "CLEAR_CLIP_SELECTION" });
                }}
              >
                <Trash2 className="h-3 w-3" aria-hidden /> Remove
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <BatchWatermarkDialog
        open={batchOpen}
        onOpenChange={setBatchOpen}
        mediaItems={project.mediaItems}
        initialPresets={presets}
      />
    </div>
  );
}
