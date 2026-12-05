import { timelineDurationMs } from "@/lib/composition/timeline";
import {
  buildProjectDirectories,
  ensureProjectDirectoryStructure,
} from "@/lib/workspace/workspace-layout";
import type {
  FileService,
  ProjectConfig,
  ProjectRecoverySnapshot,
  WorkspaceLayoutPaths,
} from "@/types";

import { createProjectBackup } from "./project-backup-service";
import { appendProjectActivity } from "./project-history-service";
import { migrateProjectConfig, needsProjectMigration } from "./project-migration";
import { saveProjectSafe } from "./project-save-service";
import { computeChecksum, validateProjectConfig } from "./project-validator";

export interface RecoveryInspection {
  available: boolean;
  valid: boolean;
  newerThanSaved: boolean;
  snapshot: ProjectRecoverySnapshot | null;
  error: string | null;
  summaryDiff: {
    savedUpdatedAt: string | null;
    recoverySavedAt: string | null;
    recoveryClipCount: number;
    recoveryDurationMs: number;
  };
}

function countClips(config: ProjectConfig): number {
  return (config.composition?.tracks ?? []).reduce(
    (sum, track) => sum + track.clips.length,
    0,
  );
}

export async function saveRecoverySnapshot(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  config: ProjectConfig,
  reason: ProjectRecoverySnapshot["reason"] = "editing",
): Promise<ProjectRecoverySnapshot | null> {
  const report = validateProjectConfig(config);
  if (!report.valid) {
    return null;
  }

  const dirs = await ensureProjectDirectoryStructure(fs, layout, config.id);
  const configJson = JSON.stringify(config);
  const checksum = computeChecksum(configJson);

  if (await fs.exists(dirs.recoverySnapshotFile)) {
    try {
      const existing = JSON.parse(
        await fs.readTextFile(dirs.recoverySnapshotFile),
      ) as Partial<ProjectRecoverySnapshot>;
      if (existing.checksum === checksum) {
        return existing as ProjectRecoverySnapshot;
      }
    } catch {
      // Replace unreadable snapshot cleanly.
    }
  }

  const snapshot: ProjectRecoverySnapshot = {
    projectId: config.id,
    savedAt: new Date().toISOString(),
    projectUpdatedAt: config.updatedAt,
    schemaVersion: config.schemaVersion,
    checksum,
    reason,
    config,
  };
  await fs.writeTextFile(dirs.recoverySnapshotFile, JSON.stringify(snapshot, null, 2));
  return snapshot;
}

export async function inspectRecoverySnapshot(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
  savedProject?: ProjectConfig | null,
): Promise<RecoveryInspection> {
  const dirs = buildProjectDirectories(layout, projectId);
  if (!(await fs.exists(dirs.recoverySnapshotFile))) {
    return {
      available: false,
      valid: false,
      newerThanSaved: false,
      snapshot: null,
      error: null,
      summaryDiff: {
        savedUpdatedAt: savedProject?.updatedAt ?? null,
        recoverySavedAt: null,
        recoveryClipCount: 0,
        recoveryDurationMs: 0,
      },
    };
  }

  try {
    const parsed = JSON.parse(
      await fs.readTextFile(dirs.recoverySnapshotFile),
    ) as Partial<ProjectRecoverySnapshot>;
    if (!parsed || !parsed.config) {
      throw new Error("Recovery snapshot is missing project payload.");
    }
    const expectedChecksum = computeChecksum(JSON.stringify(parsed.config));
    if (parsed.checksum && expectedChecksum !== parsed.checksum) {
      throw new Error("Recovery snapshot checksum mismatch.");
    }
    const validation = validateProjectConfig(parsed.config);
    if (!validation.valid) {
      throw new Error(validation.errors.join(" "));
    }

    const migratedConfig = needsProjectMigration(parsed.config)
      ? migrateProjectConfig(parsed.config, projectId).config
      : parsed.config;
    const savedAt = parsed.savedAt ?? migratedConfig.updatedAt;
    const savedUpdatedAt = savedProject?.updatedAt ?? null;
    const newerThanSaved =
      !savedUpdatedAt || savedAt.localeCompare(savedUpdatedAt) > 0;

    return {
      available: true,
      valid: true,
      newerThanSaved,
      snapshot: {
        projectId,
        savedAt,
        projectUpdatedAt: parsed.projectUpdatedAt ?? migratedConfig.updatedAt,
        schemaVersion: parsed.schemaVersion ?? migratedConfig.schemaVersion,
        checksum: expectedChecksum,
        reason: parsed.reason ?? "editing",
        config: migratedConfig,
      },
      error: null,
      summaryDiff: {
        savedUpdatedAt,
        recoverySavedAt: savedAt,
        recoveryClipCount: countClips(migratedConfig),
        recoveryDurationMs: migratedConfig.composition
          ? timelineDurationMs(migratedConfig.composition)
          : 0,
      },
    };
  } catch (cause) {
    return {
      available: true,
      valid: false,
      newerThanSaved: false,
      snapshot: null,
      error: cause instanceof Error ? cause.message : "Corrupted recovery snapshot.",
      summaryDiff: {
        savedUpdatedAt: savedProject?.updatedAt ?? null,
        recoverySavedAt: null,
        recoveryClipCount: 0,
        recoveryDurationMs: 0,
      },
    };
  }
}

export async function listWorkspaceRecoveries(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
): Promise<RecoveryInspection[]> {
  let entries;
  try {
    entries = await fs.listDirectory(layout.projects);
  } catch {
    return [];
  }
  const results: RecoveryInspection[] = [];
  for (const entry of entries) {
    if (entry.kind !== "directory") continue;
    const dirs = buildProjectDirectories(layout, entry.name);
    if (!(await fs.exists(dirs.recoverySnapshotFile))) continue;
    let savedProject: ProjectConfig | null = null;
    try {
      if (await fs.exists(dirs.projectFile)) {
        savedProject = JSON.parse(await fs.readTextFile(dirs.projectFile)) as ProjectConfig;
      }
    } catch {
      savedProject = null;
    }
    const inspection = await inspectRecoverySnapshot(fs, layout, entry.name, savedProject);
    if (inspection.available) {
      results.push(inspection);
    }
  }
  return results;
}

export async function restoreRecoverySnapshot(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<ProjectConfig> {
  const dirs = buildProjectDirectories(layout, projectId);
  let savedProject: ProjectConfig | null = null;
  try {
    if (await fs.exists(dirs.projectFile)) {
      savedProject = JSON.parse(await fs.readTextFile(dirs.projectFile)) as ProjectConfig;
    }
  } catch {
    savedProject = null;
  }

  const inspection = await inspectRecoverySnapshot(fs, layout, projectId, savedProject);
  if (!inspection.available || !inspection.valid || !inspection.snapshot) {
    throw new Error(inspection.error ?? "No valid recovery snapshot is available.");
  }

  if (savedProject && validateProjectConfig(savedProject).valid) {
    await createProjectBackup(fs, layout, savedProject, {
      description: `Pre-recovery backup before restoring snapshot (${inspection.snapshot.savedAt})`,
      reason: "pre-restore",
      force: true,
    });
  }

  const restored: ProjectConfig = {
    ...inspection.snapshot.config,
    updatedAt: new Date().toISOString(),
  };
  await saveProjectSafe(fs, layout, restored, {
    reason: "restored",
    note: `Recovered project from snapshot (${inspection.snapshot.savedAt}).`,
  });
  await appendProjectActivity(
    fs,
    layout,
    projectId,
    "recovery-restored",
    `Recovered project from crash recovery snapshot.`,
  ).catch(() => undefined);

  // Clean up recovery data ONLY after save succeeds.
  await fs.deleteEntry(dirs.recoverySnapshotFile).catch(() => undefined);
  return restored;
}

export async function dismissRecoverySnapshot(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<void> {
  const dirs = buildProjectDirectories(layout, projectId);
  await fs.deleteEntry(dirs.recoverySnapshotFile).catch(() => undefined);
  await appendProjectActivity(
    fs,
    layout,
    projectId,
    "recovery-dismissed",
    "Dismissed recovery snapshot.",
  ).catch(() => undefined);
}
