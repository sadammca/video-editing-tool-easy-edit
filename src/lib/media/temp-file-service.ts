import type { FileService, WorkspaceLayoutPaths } from "@/types";

const MANIFEST_NAME = ".videostudio-temp.json";

export interface TempManifestEntry {
  path: string;
  createdAt: string;
}

interface TempManifest {
  entries: TempManifestEntry[];
}

function manifestPath(layout: WorkspaceLayoutPaths): string {
  return `${layout.temporary}/${MANIFEST_NAME}`;
}

async function readManifest(
  files: FileService,
  layout: WorkspaceLayoutPaths,
): Promise<TempManifest> {
  const path = manifestPath(layout);
  if (!(await files.exists(path))) {
    return { entries: [] };
  }
  try {
    const parsed = JSON.parse(await files.readTextFile(path)) as Partial<TempManifest>;
    return {
      entries: Array.isArray(parsed.entries)
        ? parsed.entries.filter(
            (entry): entry is TempManifestEntry =>
              Boolean(entry) &&
              typeof entry === "object" &&
              typeof (entry as TempManifestEntry).path === "string",
          )
        : [],
    };
  } catch {
    return { entries: [] };
  }
}

async function writeManifest(
  files: FileService,
  layout: WorkspaceLayoutPaths,
  manifest: TempManifest,
): Promise<void> {
  await files.ensureDirectory(layout.temporary);
  await files.writeTextFile(manifestPath(layout), JSON.stringify(manifest, null, 2));
}

/** Register an app-created temporary file before touching the filesystem. */
export async function trackTempFile(
  files: FileService,
  layout: WorkspaceLayoutPaths,
  path: string,
): Promise<void> {
  const manifest = await readManifest(files, layout);
  if (manifest.entries.some((entry) => entry.path === path)) {
    return;
  }
  manifest.entries.push({ path, createdAt: new Date().toISOString() });
  await writeManifest(files, layout, manifest);
}

export async function untrackTempFile(
  files: FileService,
  layout: WorkspaceLayoutPaths,
  path: string,
): Promise<void> {
  const manifest = await readManifest(files, layout);
  const next = manifest.entries.filter((entry) => entry.path !== path);
  if (next.length !== manifest.entries.length) {
    await writeManifest(files, layout, { entries: next });
  }
}

/**
 * Delete only files recorded in the temp manifest. Unknown files are never
 * removed, so a user cannot lose unrelated content.
 */
export async function cleanupTrackedTempFiles(
  files: FileService,
  layout: WorkspaceLayoutPaths,
): Promise<{ removed: string[]; failed: string[] }> {
  const manifest = await readManifest(files, layout);
  const removed: string[] = [];
  const failed: string[] = [];
  for (const entry of manifest.entries) {
    try {
      if (await files.exists(entry.path)) {
        await files.deleteEntry(entry.path);
      }
      removed.push(entry.path);
    } catch {
      failed.push(entry.path);
    }
  }
  const remaining = manifest.entries.filter((entry) => failed.includes(entry.path));
  await writeManifest(files, layout, { entries: remaining });
  return { removed, failed };
}
