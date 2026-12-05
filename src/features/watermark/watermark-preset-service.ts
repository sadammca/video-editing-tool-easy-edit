import { addWatermarkClip, updateClip } from "@/lib/composition/timeline";
import { createId } from "@/lib/utilities/id";
import { buildWorkspaceLayout } from "@/lib/workspace/workspace-layout";
import type { FileService } from "@/types";
import type { ProjectComposition, WatermarkClip } from "@/types/composition";
import type { WatermarkPreset } from "@/types/watermark";

const PRESETS_FILENAME = "watermark-presets.json";

export function watermarkPresetsFilePath(workspaceRoot: string): string {
  const layout = buildWorkspaceLayout(workspaceRoot);
  return `${layout.settings}/${PRESETS_FILENAME}`;
}

function normalizePresetList(raw: unknown): WatermarkPreset[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (item): item is WatermarkPreset =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as WatermarkPreset).id === "string" &&
      typeof (item as WatermarkPreset).name === "string" &&
      typeof (item as WatermarkPreset).watermarkKind === "string",
  );
}

export async function listWatermarkPresets(
  files: FileService,
  workspaceRoot: string,
): Promise<WatermarkPreset[]> {
  const path = watermarkPresetsFilePath(workspaceRoot);
  try {
    if (!(await files.exists(path))) {
      return [];
    }
    const text = await files.readTextFile(path);
    return normalizePresetList(JSON.parse(text)).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );
  } catch {
    return [];
  }
}

async function writeWatermarkPresets(
  files: FileService,
  workspaceRoot: string,
  presets: WatermarkPreset[],
): Promise<void> {
  const layout = buildWorkspaceLayout(workspaceRoot);
  await files.ensureDirectory(layout.settings);
  await files.writeTextFile(
    watermarkPresetsFilePath(workspaceRoot),
    JSON.stringify(presets, null, 2),
  );
}

export function createWatermarkPresetFromClip(
  clip: WatermarkClip,
  name: string,
): WatermarkPreset {
  const now = new Date().toISOString();
  return {
    id: createId("wm-preset"),
    name: name.trim() || clip.label || "Watermark Preset",
    watermarkKind: clip.watermarkKind,
    mediaId: clip.mediaId,
    text: clip.text,
    fontFamily: clip.fontFamily,
    fontSize: clip.fontSize,
    fontWeight: clip.fontWeight,
    color: clip.color,
    align: clip.align,
    textBackgroundColor: clip.textBackgroundColor,
    textBackgroundOpacity: clip.textBackgroundOpacity,
    textOutlineColor: clip.textOutlineColor,
    textOutlineWidth: clip.textOutlineWidth,
    alignment: clip.alignment,
    positionMode: clip.positionMode,
    marginX: clip.marginX,
    marginY: clip.marginY,
    widthPercent: clip.widthPercent,
    heightPercent: clip.heightPercent,
    preserveAspectRatio: clip.preserveAspectRatio,
    blendMode: clip.blendMode,
    applyToEntireVideo: clip.applyToEntireVideo,
    defaultDurationMs: clip.durationMs,
    transform: { ...clip.transform },
    createdAt: now,
    updatedAt: now,
  };
}

export async function saveWatermarkPreset(
  files: FileService,
  workspaceRoot: string,
  preset: WatermarkPreset,
): Promise<WatermarkPreset[]> {
  const existing = await listWatermarkPresets(files, workspaceRoot);
  const now = new Date().toISOString();
  const nextPreset: WatermarkPreset = {
    ...preset,
    name: preset.name.trim() || "Watermark Preset",
    transform: { ...preset.transform },
    updatedAt: now,
  };
  const foundIndex = existing.findIndex((item) => item.id === nextPreset.id);
  const updated =
    foundIndex >= 0
      ? existing.map((item) => (item.id === nextPreset.id ? nextPreset : item))
      : [nextPreset, ...existing];
  await writeWatermarkPresets(files, workspaceRoot, updated);
  return updated;
}

export async function duplicateWatermarkPreset(
  files: FileService,
  workspaceRoot: string,
  presetId: string,
): Promise<{ presets: WatermarkPreset[]; duplicated: WatermarkPreset | null }> {
  const existing = await listWatermarkPresets(files, workspaceRoot);
  const source = existing.find((item) => item.id === presetId);
  if (!source) {
    return { presets: existing, duplicated: null };
  }
  const now = new Date().toISOString();
  const copy: WatermarkPreset = {
    ...source,
    id: createId("wm-preset"),
    name: `${source.name} copy`,
    transform: { ...source.transform },
    createdAt: now,
    updatedAt: now,
  };
  const next = [copy, ...existing];
  await writeWatermarkPresets(files, workspaceRoot, next);
  return { presets: next, duplicated: copy };
}

export async function deleteWatermarkPreset(
  files: FileService,
  workspaceRoot: string,
  presetId: string,
): Promise<WatermarkPreset[]> {
  const existing = await listWatermarkPresets(files, workspaceRoot);
  const next = existing.filter((item) => item.id !== presetId);
  await writeWatermarkPresets(files, workspaceRoot, next);
  return next;
}

export function applyPresetToWatermarkClip(
  composition: ProjectComposition,
  clipId: string,
  preset: WatermarkPreset,
): ProjectComposition {
  return updateClip<WatermarkClip>(composition, clipId, {
    watermarkKind: preset.watermarkKind,
    mediaId: preset.mediaId,
    text: preset.text,
    fontFamily: preset.fontFamily,
    fontSize: preset.fontSize,
    fontWeight: preset.fontWeight,
    color: preset.color,
    align: preset.align,
    textBackgroundColor: preset.textBackgroundColor,
    textBackgroundOpacity: preset.textBackgroundOpacity,
    textOutlineColor: preset.textOutlineColor,
    textOutlineWidth: preset.textOutlineWidth,
    alignment: preset.alignment,
    positionMode: preset.positionMode,
    marginX: preset.marginX,
    marginY: preset.marginY,
    widthPercent: preset.widthPercent,
    heightPercent: preset.heightPercent,
    preserveAspectRatio: preset.preserveAspectRatio,
    blendMode: preset.blendMode,
    applyToEntireVideo: preset.applyToEntireVideo,
    durationMs: preset.defaultDurationMs,
    transform: { ...preset.transform },
  });
}

export function addWatermarkFromPreset(
  composition: ProjectComposition,
  preset: WatermarkPreset,
  trackId: string,
): { composition: ProjectComposition; clip: WatermarkClip } {
  const added = addWatermarkClip(composition, {
    trackId,
    watermarkKind: preset.watermarkKind,
    mediaId: preset.mediaId,
    label: preset.name,
    text: preset.text,
    durationMs: preset.defaultDurationMs,
    applyToEntireVideo: preset.applyToEntireVideo,
  });
  return {
    composition: applyPresetToWatermarkClip(added.composition, added.clip.id, preset),
    clip: {
      ...added.clip,
      watermarkKind: preset.watermarkKind,
      mediaId: preset.mediaId,
      text: preset.text,
      fontFamily: preset.fontFamily,
      fontSize: preset.fontSize,
      fontWeight: preset.fontWeight,
      color: preset.color,
      align: preset.align,
      textBackgroundColor: preset.textBackgroundColor,
      textBackgroundOpacity: preset.textBackgroundOpacity,
      textOutlineColor: preset.textOutlineColor,
      textOutlineWidth: preset.textOutlineWidth,
      alignment: preset.alignment,
      positionMode: preset.positionMode,
      marginX: preset.marginX,
      marginY: preset.marginY,
      widthPercent: preset.widthPercent,
      heightPercent: preset.heightPercent,
      preserveAspectRatio: preset.preserveAspectRatio,
      blendMode: preset.blendMode,
      applyToEntireVideo: preset.applyToEntireVideo,
      durationMs: preset.defaultDurationMs,
      transform: { ...preset.transform },
    },
  };
}
