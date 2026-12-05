import { createId } from "@/lib/utilities/id";
import {
  buildProjectDirectories,
  ensureProjectDirectoryStructure,
} from "@/lib/workspace/workspace-layout";
import type {
  BackupReason,
  FileService,
  ProjectBackupEntry,
  ProjectConfig,
  WorkspaceLayoutPaths,
} from "@/types";

import { appendProjectActivity } from "./project-history-service";
import { migrateProjectConfig, needsProjectMigration } from "./project-migration";
import { saveProjectSafe } from "./project-save-service";
import { computeChecksum, validateProjectConfig } from "./project-validator";

const DEFAULT_BACKUP_RETENTION = 12;

export interface CreateBackupOptions {
  description: string;
  reason?: BackupReason;
  retentionCount?: number;
  force?: boolean;
}

export interface BackupValidationResult {
  valid: boolean;
  entry: ProjectBackupEntry;
  config: ProjectConfig | null;
  errors: string[];
}

async function readBackupIndex(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<ProjectBackupEntry[]> {
  const dirs = buildProjectDirectories(layout, projectId);
  try {
    if (!(await fs.exists(dirs.backupIndexFile))) {
      return [];
    }
    const parsed = JSON.parse(await fs.readTextFile(dirs.backupIndexFile)) as unknown;
    return Array.isArray(parsed) ? (parsed as ProjectBackupEntry[]) : [];
  } catch {
    return [];
  }
}

async function writeBackupIndex(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
  entries: ProjectBackupEntry[],
): Promise<void> {
  const dirs = buildProjectDirectories(layout, projectId);
  await fs.ensureDirectory(dirs.backupsDir);
  await fs.writeTextFile(dirs.backupIndexFile, JSON.stringify(entries, null, 2));
}

export async function listProjectBackups(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
): Promise<ProjectBackupEntry[]> {
  const entries = await readBackupIndex(fs, layout, projectId);
  const existing: ProjectBackupEntry[] = [];
  const dirs = buildProjectDirectories(layout, projectId);
  for (const entry of entries) {
    if (await fs.exists(`${dirs.backupsDir}/${entry.relativePath}`)) {
      existing.push(entry);
    }
  }
  return existing.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createProjectBackup(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  project: ProjectConfig,
  options: CreateBackupOptions,
): Promise<{ created: boolean; entry: ProjectBackupEntry }> {
  const dirs = await ensureProjectDirectoryStructure(fs, layout, project.id);
  const serialized = JSON.stringify(project, null, 2);
  const checksum = computeChecksum(serialized);
  const existing = await listProjectBackups(fs, layout, project.id);

  if (!options.force && existing[0]?.checksum === checksum) {
    return { created: false, entry: existing[0] };
  }

  const backupId = createId("bkp");
  const filename = `${backupId}.json`;
  const targetPath = `${dirs.backupsDir}/${filename}`;
  const tempPath = `${dirs.backupsDir}/.${filename}.tmp`;

  try {
    await fs.writeTextFile(tempPath, serialized);
    const written = await fs.readTextFile(tempPath);
    if (written !== serialized) {
      throw new Error("Backup verification failed.");
    }
    await fs.writeTextFile(targetPath, serialized);
  } finally {
    await fs.deleteEntry(tempPath).catch(() => undefined);
  }

  const entry: ProjectBackupEntry = {
    id: backupId,
    projectId: project.id,
    createdAt: new Date().toISOString(),
    schemaVersion: project.schemaVersion,
    description: options.description.trim() || "Project backup",
    reason: options.reason ?? "manual",
    relativePath: filename,
    checksum,
    sizeBytes: serialized.length,
  };

  const retention = Math.max(2, options.retentionCount ?? DEFAULT_BACKUP_RETENTION);
  const ordered = [entry, ...existing];
  const kept = ordered.slice(0, retention);
  const pruned = ordered.slice(retention);

  for (const oldEntry of pruned) {
    await fs.deleteEntry(`${dirs.backupsDir}/${oldEntry.relativePath}`).catch(() => undefined);
  }

  await writeBackupIndex(fs, layout, project.id, kept);
  await appendProjectActivity(
    fs,
    layout,
    project.id,
    "backup-created",
    `Created backup (${entry.reason}): ${entry.description}`,
  ).catch(() => undefined);

  return { created: true, entry };
}

export async function validateProjectBackup(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
  backupId: string,
): Promise<BackupValidationResult> {
  const entries = await readBackupIndex(fs, layout, projectId);
  const entry = entries.find((item) => item.id === backupId);
  if (!entry) {
    throw new Error(`Backup "${backupId}" was not found.`);
  }

  const dirs = buildProjectDirectories(layout, projectId);
  const path = `${dirs.backupsDir}/${entry.relativePath}`;
  if (!(await fs.exists(path))) {
    return {
      valid: false,
      entry,
      config: null,
      errors: ["Backup file is missing on disk."],
    };
  }

  const rawText = await fs.readTextFile(path);
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      entry,
      config: null,
      errors: ["Backup file contains corrupted JSON."],
    };
  }

  const actualChecksum = computeChecksum(rawText);
  if (entry.checksum && actualChecksum !== entry.checksum) {
    return {
      valid: false,
      entry,
      config: null,
      errors: ["Backup checksum mismatch; the backup file may be corrupted."],
    };
  }

  const report = validateProjectConfig(parsed);
  if (!report.valid) {
    return {
      valid: false,
      entry,
      config: null,
      errors: report.errors,
    };
  }

  const config = needsProjectMigration(parsed)
    ? migrateProjectConfig(parsed, projectId).config
    : (parsed as ProjectConfig);

  return {
    valid: true,
    entry,
    config,
    errors: [],
  };
}

/**
 * Validate a backup, snapshot the current valid project before replacing it,
 * and restore cleanly without risking loss of the current state.
 */
export async function restoreProjectBackup(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  projectId: string,
  backupId: string,
): Promise<ProjectConfig> {
  const validation = await validateProjectBackup(fs, layout, projectId, backupId);
  if (!validation.valid || !validation.config) {
    throw new Error(validation.errors[0] ?? "Selected backup failed validation.");
  }

  const dirs = buildProjectDirectories(layout, projectId);
  if (await fs.exists(dirs.projectFile)) {
    try {
      const currentRaw = JSON.parse(await fs.readTextFile(dirs.projectFile)) as unknown;
      if (validateProjectConfig(currentRaw).valid) {
        await createProjectBackup(fs, layout, currentRaw as ProjectConfig, {
          description: `Pre-restore snapshot before restoring ${validation.entry.createdAt}`,
          reason: "pre-restore",
          force: true,
        });
      }
    } catch {
      // If current project.json is unreadable/corrupted, we still allow restoring the valid backup.
    }
  }

  const restored: ProjectConfig = {
    ...validation.config,
    updatedAt: new Date().toISOString(),
  };
  await saveProjectSafe(fs, layout, restored, {
    reason: "restored",
    note: `Restored backup "${validation.entry.description}".`,
  });
  await appendProjectActivity(
    fs,
    layout,
    projectId,
    "backup-restored",
    `Restored backup ${validation.entry.id}.`,
  ).catch(() => undefined);

  return restored;
}
