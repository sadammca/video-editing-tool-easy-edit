import { ensureProjectDirectoryStructure } from "@/lib/workspace/workspace-layout";
import type { FileService, ProjectConfig, WorkspaceLayoutPaths } from "@/types";

import { appendProjectActivity, buildProjectSummary } from "./project-history-service";
import { computeChecksum, validateProjectConfig } from "./project-validator";

export interface SafeSaveResult {
  project: ProjectConfig;
  checksum: string;
  metadataWritten: boolean;
}

// Per-project async queue prevents overlapping writes from interleaving temp files.
const projectWriteQueues = new Map<string, Promise<unknown>>();

function enqueueProjectWrite<T>(projectId: string, task: () => Promise<T>): Promise<T> {
  const previous = projectWriteQueues.get(projectId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(task);
  projectWriteQueues.set(projectId, next);
  return next.finally(() => {
    if (projectWriteQueues.get(projectId) === next) {
      projectWriteQueues.delete(projectId);
    }
  });
}

async function cleanupStaleTempFiles(
  fs: FileService,
  projectRoot: string,
): Promise<void> {
  try {
    const entries = await fs.listDirectory(projectRoot);
    for (const entry of entries) {
      if (
        entry.kind === "file" &&
        (entry.name.startsWith("project.json.tmp") ||
          entry.name.startsWith("metadata.json.tmp") ||
          entry.name === "project.json.bak.tmp")
      ) {
        await fs.deleteEntry(entry.path).catch(() => undefined);
      }
    }
  } catch {
    // Directory might not exist yet or listing failed; ignore safely.
  }
}

async function writeVerifiedTempThenReplace(
  fs: FileService,
  targetPath: string,
  tempPath: string,
  payload: string,
): Promise<void> {
  let previousValid: string | null = null;
  if (await fs.exists(targetPath)) {
    try {
      const existing = await fs.readTextFile(targetPath);
      JSON.parse(existing);
      previousValid = existing;
    } catch {
      previousValid = null;
    }
  }

  // 1. Write to temp file first and verify readable + parsable.
  await fs.writeTextFile(tempPath, payload);
  const writtenTemp = await fs.readTextFile(tempPath);
  if (writtenTemp !== payload) {
    await fs.deleteEntry(tempPath).catch(() => undefined);
    throw new Error("Temporary project verification failed before replacement.");
  }

  // 2. Replace target safely, restoring previous valid copy if the write fails mid-flight.
  try {
    await fs.writeTextFile(targetPath, writtenTemp);
    const verifiedTarget = await fs.readTextFile(targetPath);
    if (verifiedTarget !== payload) {
      throw new Error("Target file verification mismatch after write.");
    }
  } catch (cause) {
    if (previousValid !== null) {
      await fs.writeTextFile(targetPath, previousValid).catch(() => undefined);
    }
    throw cause;
  } finally {
    await fs.deleteEntry(tempPath).catch(() => undefined);
  }
}

/**
 * Validate, serialize, verify via temporary file, and atomically replace `project.json`
 * and `metadata.json` without deleting the previous valid project copy on failure.
 */
export async function saveProjectSafe(
  fs: FileService,
  layout: WorkspaceLayoutPaths,
  project: ProjectConfig,
  options?: { reason?: "saved" | "autosaved" | "migrated" | "restored"; note?: string },
): Promise<SafeSaveResult> {
  const report = validateProjectConfig(project);
  if (!report.valid) {
    throw new Error(`Refusing to save invalid project: ${report.errors.join(" ")}`);
  }

  return enqueueProjectWrite(project.id, async () => {
    const dirs = await ensureProjectDirectoryStructure(fs, layout, project.id);
    await cleanupStaleTempFiles(fs, dirs.root);

    const normalized: ProjectConfig = {
      ...project,
      location: project.location ?? dirs.root,
    };
    const serialized = JSON.stringify(normalized, null, 2);
    // Confirm round-trip JSON parsing before writing.
    JSON.parse(serialized);

    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const projectTemp = `${dirs.root}/project.json.tmp.${nonce}`;
    await writeVerifiedTempThenReplace(fs, dirs.projectFile, projectTemp, serialized);

    const summary = buildProjectSummary(normalized, dirs.root);
    const summaryPayload = JSON.stringify(summary, null, 2);
    const metadataTemp = `${dirs.root}/metadata.json.tmp.${nonce}`;
    let metadataWritten = false;
    try {
      await writeVerifiedTempThenReplace(fs, dirs.metadataFile, metadataTemp, summaryPayload);
      metadataWritten = true;
    } catch {
      // Metadata failure must not invalidate an already-committed project.json save.
      metadataWritten = false;
    }

    await appendProjectActivity(
      fs,
      layout,
      normalized.id,
      options?.reason ?? "saved",
      options?.note ?? "Saved project safely.",
    ).catch(() => undefined);

    return {
      project: normalized,
      checksum: computeChecksum(serialized),
      metadataWritten,
    };
  });
}
