import type {
  FileService,
  MediaReference,
  MediaService,
  MediaSource,
} from "@/types";

import type { ImportProgress } from "./media-import-service";
import { importMediaSources } from "./media-import-service";

export interface RelinkMediaOptions {
  mediaService: MediaService;
  fileService: FileService;
  workspaceRoot: string;
  projectId: string;
  otherMedia: MediaReference[];
  signal?: AbortSignal;
  onProgress?: (progress: ImportProgress) => void;
}

/**
 * Import replacement bytes while preserving the stable media id so timeline
 * clips and inspector state continue to point at the same reference.
 */
export async function relinkMediaReference(
  existing: MediaReference,
  source: MediaSource,
  options: RelinkMediaOptions,
): Promise<{ reference: MediaReference; warnings: string[] }> {
  const outcome = await importMediaSources([source], {
    mediaService: options.mediaService,
    fileService: options.fileService,
    workspaceRoot: options.workspaceRoot,
    projectId: options.projectId,
    existing: options.otherMedia.filter((item) => item.id !== existing.id),
    signal: options.signal,
    onProgress: options.onProgress,
  });

  const imported = outcome.imported[0];
  if (imported) {
    return {
      reference: { ...imported.reference, id: existing.id },
      warnings: imported.warnings,
    };
  }
  const skipped = outcome.skipped[0];
  if (skipped) {
    throw new Error(skipped.reason);
  }
  const failed = outcome.failed[0];
  throw new Error(failed?.message ?? "The replacement file could not be imported.");
}
