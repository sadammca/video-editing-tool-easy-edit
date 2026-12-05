import { createId } from "@/lib/utilities/id";
import { relativeToWorkspace } from "@/lib/utilities/path";
import {
  buildWorkspaceLayout,
  managedMediaPath,
  temporaryImportPath,
  thumbnailPathFor,
} from "@/lib/workspace/workspace-layout";
import type {
  FileService,
  MediaImportFailure,
  MediaImportOutcome,
  MediaImportSkip,
  MediaReference,
  MediaService,
  MediaSource,
  MediaValidationResult,
} from "@/types";

import { fingerprintMedia, findDuplicateByFingerprint } from "./media-fingerprint";
import { EMPTY_MEDIA_METADATA } from "./media-metadata";
import { validateMediaCandidate } from "./media-validation-service";
import { trackTempFile, untrackTempFile } from "./temp-file-service";

const HEADER_BYTES = 64;

export interface ImportProgress {
  sourceName: string;
  phase: "validating" | "probing" | "copying" | "thumbnail" | "done";
  percent: number;
}

export interface ImportMediaOptions {
  mediaService: MediaService;
  fileService: FileService;
  workspaceRoot: string;
  projectId: string;
  existing: MediaReference[];
  signal?: AbortSignal;
  onProgress?: (progress: ImportProgress) => void;
}

function progress(
  options: ImportMediaOptions,
  sourceName: string,
  phase: ImportProgress["phase"],
  percent: number,
): void {
  options.onProgress?.({ sourceName, phase, percent });
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function failure(sourceName: string, cause: unknown): MediaImportFailure {
  return {
    sourceName,
    message: cause instanceof Error ? cause.message : "The media file could not be imported.",
    issues: [],
  };
}

function validationFailure(
  sourceName: string,
  validation: MediaValidationResult,
): MediaImportFailure {
  return {
    sourceName,
    message: validation.issues.map((issue) => issue.message).join(" "),
    issues: validation.issues,
  };
}

async function prepareSource(
  source: MediaSource,
  options: ImportMediaOptions,
): Promise<
  | { status: "invalid"; validation: MediaValidationResult }
  | { status: "duplicate"; duplicate: MediaReference; validation: MediaValidationResult }
  | {
      status: "ready";
      validation: MediaValidationResult;
      fingerprint: string;
      header: Uint8Array;
    }
> {
  progress(options, source.name, "validating", 5);
  const header = await options.mediaService.readHeader(source, HEADER_BYTES);
  const validation = validateMediaCandidate({
    name: source.name,
    sizeBytes: source.sizeBytes,
    mimeType: source.mimeType,
    lastModifiedMs: source.lastModifiedMs,
    header,
  });
  if (!validation.valid) {
    return { status: "invalid", validation };
  }

  const fingerprint = await fingerprintMedia(header, {
    name: source.name,
    sizeBytes: source.sizeBytes,
    lastModifiedMs: source.lastModifiedMs,
  });
  const duplicate = findDuplicateByFingerprint(options.existing, fingerprint);
  if (duplicate) {
    return { status: "duplicate", duplicate, validation };
  }
  return { status: "ready", validation, fingerprint, header };
}

/**
 * Import media into the active workspace: validate, probe, copy through a
 * tracked temporary file, cache a thumbnail and return a portable reference.
 */
export async function importMediaSources(
  sources: MediaSource[],
  options: ImportMediaOptions,
): Promise<MediaImportOutcome> {
  const outcome: MediaImportOutcome = { imported: [], skipped: [], failed: [] };
  const layout = buildWorkspaceLayout(options.workspaceRoot);
  const known = [...options.existing];

  for (const source of sources) {
    if (options.signal?.aborted) {
      throw new DOMException("Import was cancelled.", "AbortError");
    }

    let tempPath: string | null = null;
    try {
      const prepared = await prepareSource(source, options);
      if (prepared.status === "invalid") {
        outcome.failed.push(validationFailure(source.name, prepared.validation));
        continue;
      }
      if (prepared.status === "duplicate") {
        const skip: MediaImportSkip = {
          sourceName: source.name,
          reason: `Already imported as "${prepared.duplicate.name}".`,
          duplicateOf: prepared.duplicate.id,
        };
        outcome.skipped.push(skip);
        continue;
      }

      const kind = prepared.validation.kind;
      const extension = prepared.validation.extension;
      if (!kind || !extension) {
        outcome.failed.push({
          sourceName: source.name,
          message: "The media type could not be determined.",
          issues: [],
        });
        continue;
      }

      progress(options, source.name, "probing", 20);
      let metadata = EMPTY_MEDIA_METADATA;
      const warnings: string[] = [];
      try {
        const probe = await options.mediaService.probe(source, {
          signal: options.signal,
        });
        metadata = probe.metadata;
        warnings.push(...probe.warnings);
      } catch (cause) {
        if (isAbort(cause)) {
          throw cause;
        }
        warnings.push(
          "Metadata could not be read by this browser. The file is stored, but preview details may be unavailable.",
        );
      }

      const mediaId = createId("media");
      const finalPath = managedMediaPath(layout, kind, mediaId, extension);
      const thumbnailPath = thumbnailPathFor(
        layout,
        mediaId,
        source.lastModifiedMs,
        source.sizeBytes,
      );
      tempPath = temporaryImportPath(layout, mediaId, extension);

      progress(options, source.name, "copying", 45);
      await trackTempFile(options.fileService, layout, tempPath);
      await options.mediaService.copyToWorkspace(source, tempPath, {
        signal: options.signal,
        onProgress: (percent) =>
          progress(options, source.name, "copying", 45 + Math.round(percent * 0.35)),
      });
      await options.fileService.copyFile(tempPath, finalPath);
      await options.fileService.deleteEntry(tempPath);
      await untrackTempFile(options.fileService, layout, tempPath);
      tempPath = null;

      let hasThumbnail = false;
      progress(options, source.name, "thumbnail", 85);
      try {
        const thumbnail = await options.mediaService.generateThumbnail(source, {
          signal: options.signal,
        });
        if (thumbnail && thumbnail.byteLength > 0) {
          await options.fileService.writeBinaryFile(thumbnailPath, thumbnail);
          hasThumbnail = true;
        }
      } catch (cause) {
        if (isAbort(cause)) {
          throw cause;
        }
        warnings.push("A thumbnail could not be generated for this file.");
      }

      const reference: MediaReference = {
        id: mediaId,
        projectId: options.projectId,
        name: source.name,
        kind,
        extension,
        mimeType: prepared.validation.mimeType,
        sizeBytes: source.sizeBytes,
        fingerprint: prepared.fingerprint,
        sourceKind: "managed-copy",
        workspaceRoot: options.workspaceRoot,
        relativePath: relativeToWorkspace(options.workspaceRoot, finalPath),
        sourcePath: finalPath,
        importedAt: new Date().toISOString(),
        lastModifiedMs: source.lastModifiedMs,
        metadata,
        thumbnailPath: hasThumbnail ? thumbnailPath : null,
        availability: "available",
      };

      known.push(reference);
      outcome.imported.push({
        sourceName: source.name,
        reference,
        warnings: Array.from(new Set(warnings)),
      });
      progress(options, source.name, "done", 100);
    } catch (cause) {
      if (isAbort(cause) || options.signal?.aborted) {
        if (tempPath) {
          await options.fileService.deleteEntry(tempPath).catch(() => undefined);
          await untrackTempFile(options.fileService, layout, tempPath).catch(() => undefined);
        }
        throw new DOMException("Import was cancelled.", "AbortError");
      }
      if (tempPath) {
        await options.fileService.deleteEntry(tempPath).catch(() => undefined);
        await untrackTempFile(options.fileService, layout, tempPath).catch(() => undefined);
      }
      outcome.failed.push(failure(source.name, cause));
    }
  }

  return outcome;
}
