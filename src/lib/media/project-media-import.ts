import type { StudioProject } from "@/features/projects/types";
import { importMediaSources } from "@/lib/media/media-import-service";
import type { MediaImportOutcome, PlatformService } from "@/types";
import type { ProjectComposition } from "@/types/composition";

/**
 * Shared project media import helper that reuses the Phase 04 validation,
 * fingerprinting, temp-manifest staging and workspace copy pipeline.
 */
export async function importProjectMediaFiles(params: {
  files: File[];
  service: PlatformService;
  workspaceRoot: string;
  project: StudioProject;
  composition?: ProjectComposition;
  saveProject: (project: StudioProject) => Promise<StudioProject>;
  onProgress?: (label: string) => void;
}): Promise<MediaImportOutcome> {
  const { files, service, workspaceRoot, project, composition, saveProject, onProgress } = params;
  const sources = await service.media.registerFiles(files);
  const outcome = await importMediaSources(sources, {
    mediaService: service.media,
    fileService: service.files,
    workspaceRoot,
    projectId: project.id,
    existing: project.mediaItems,
    onProgress: onProgress
      ? (progress) => onProgress(`${progress.phase}: ${progress.sourceName} (${progress.percent}%)`)
      : undefined,
  });

  const imported = outcome.imported.map((entry) => entry.reference);
  if (imported.length > 0) {
    await saveProject({
      ...project,
      composition: composition ?? project.composition,
      mediaItems: [...project.mediaItems, ...imported],
    });
  }
  return outcome;
}
