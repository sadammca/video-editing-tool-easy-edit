import { APP_CONFIG } from "@/config/app";
import { markVideoClipsWithoutAudio } from "@/lib/export/browser-render-args";
import { buildRenderPlan } from "@/lib/export/render-plan";
import { assertSafeRelativePath, joinWorkspacePath } from "@/lib/utilities/path";
import {
  UnsupportedOperationError,
  type AppInfo,
  type ExportCapabilities,
  type ExportFormat,
  type ExportProgress,
  type ExportRequest,
  type ExportService,
  type FileEntry,
  type FileService,
  type JobHandle,
  type MediaAvailability,
  type MediaCapabilities,
  type MediaCopyOptions,
  type MediaPickerOptions,
  type MediaProbeOptions,
  type MediaProbeResult,
  type MediaReference,
  type MediaService,
  type MediaSource,
  type PlatformCapabilities,
  type PlatformInfo,
  type PlatformService,
  type ProjectConfig,
  type ProjectStore,
  type ProjectSummary,
  type ThumbnailOptions,
  type WorkspaceInfo,
  type WorkspaceService,
  type WorkspaceValidationResult,
} from "@/types";
import type { ProjectComposition } from "@/types/composition";

import { invokeCommand } from "./tauri-client";

function resolveDesktopMediaPath(
  reference: MediaReference,
  workspaceRoot?: string,
): string | null {
  if (reference.sourceKind === "external-reference") {
    return reference.sourcePath || null;
  }
  if (!workspaceRoot) {
    return reference.sourcePath || reference.relativePath || null;
  }
  try {
    const relative = assertSafeRelativePath(
      reference.relativePath ?? reference.sourcePath,
    );
    return joinWorkspacePath(workspaceRoot, relative);
  } catch {
    return null;
  }
}

/** Probe video clips so silent files do not reference missing `[N:a]` (F-14). */
async function compositionWithAudioFlags(
  composition: ProjectComposition,
  mediaItems: MediaReference[],
  workspaceRoot?: string,
): Promise<ProjectComposition> {
  const silent = new Set<string>();
  const videos = mediaItems.filter((item) => item.kind === "video");
  await Promise.all(
    videos.map(async (item) => {
      const path = resolveDesktopMediaPath(item, workspaceRoot);
      if (!path) return;
      try {
        const hasAudio = await invokeCommand<boolean>("probe_has_audio_stream", { path });
        if (!hasAudio) {
          silent.add(item.id);
        }
      } catch {
        // If ffprobe fails, leave hasAudioStream unchanged (plan may still fail loudly).
      }
    }),
  );
  return markVideoClipsWithoutAudio(composition, silent);
}

/**
 * Desktop adapter. All privileged work crosses the Tauri IPC boundary.
 * No direct filesystem or process access exists in the frontend.
 */
export class DesktopPlatformService implements PlatformService {
  readonly info: PlatformInfo = {
    kind: "desktop",
    isDesktop: true,
    isBrowser: false,
  };

  readonly capabilities: PlatformCapabilities = {
    nativeFileSystem: true,
    nativeDirectoryPicker: true,
    // FFmpeg integration is scheduled for a later phase.
    ffmpeg: false,
    persistentWorkspace: true,
  };

  readonly workspace: WorkspaceService;
  readonly files: FileService;
  readonly projects: ProjectStore;
  readonly media: MediaService;
  readonly exports: ExportService;

  constructor() {
    this.workspace = new DesktopWorkspaceService();
    this.files = new DesktopFileService();
    this.projects = new DesktopProjectStore();
    this.media = new DesktopMediaService();
    this.exports = new DesktopExportService();
  }

  async getAppInfo(): Promise<AppInfo> {
    const info = await invokeCommand<{
      name: string;
      version: string;
      tauriVersion?: string;
    }>("app_info");
    return {
      name: info.name,
      version: info.version,
      tauriVersion: info.tauriVersion,
    };
  }
}

class DesktopWorkspaceService implements WorkspaceService {
  async selectWorkspace(): Promise<WorkspaceInfo | null> {
    return invokeCommand<WorkspaceInfo | null>("select_workspace");
  }

  async getLastWorkspace(): Promise<WorkspaceInfo | null> {
    return invokeCommand<WorkspaceInfo | null>("get_last_workspace");
  }

  async setLastWorkspace(path: string): Promise<void> {
    await invokeCommand<void>("set_last_workspace", { path });
  }

  async clearLastWorkspace(): Promise<void> {
    await invokeCommand<void>("clear_last_workspace");
  }

  async validateWorkspace(path: string): Promise<WorkspaceValidationResult> {
    return invokeCommand<WorkspaceValidationResult>("validate_workspace", { path });
  }

  async initializeWorkspace(path: string): Promise<WorkspaceInfo> {
    return invokeCommand<WorkspaceInfo>("initialize_workspace", { path });
  }
}

class DesktopFileService implements FileService {
  async exists(path: string): Promise<boolean> {
    return invokeCommand<boolean>("file_exists", { path });
  }

  async listDirectory(path: string): Promise<FileEntry[]> {
    return invokeCommand<FileEntry[]>("list_directory", { path });
  }

  async readTextFile(path: string): Promise<string> {
    return invokeCommand<string>("read_text_file", { path });
  }

  async writeTextFile(path: string, contents: string): Promise<void> {
    await invokeCommand<void>("write_text_file", { path, contents });
  }

  async readBinaryFile(path: string): Promise<Uint8Array> {
    const bytes = await invokeCommand<number[]>("read_binary_file", { path });
    return Uint8Array.from(bytes);
  }

  async writeBinaryFile(path: string, data: Uint8Array): Promise<void> {
    await invokeCommand<void>("write_binary_file", { path, data: Array.from(data) });
  }

  async copyFile(fromPath: string, toPath: string): Promise<void> {
    await invokeCommand<void>("copy_file", { fromPath, toPath });
  }

  async deleteEntry(path: string): Promise<void> {
    await invokeCommand<void>("delete_entry", { path });
  }

  async ensureDirectory(path: string): Promise<void> {
    await invokeCommand<void>("ensure_directory", { path });
  }
}

class DesktopProjectStore implements ProjectStore {
  async list(): Promise<ProjectSummary[]> {
    return invokeCommand<ProjectSummary[]>("list_projects");
  }

  async read(projectId: string): Promise<ProjectConfig> {
    return invokeCommand<ProjectConfig>("read_project", { projectId });
  }

  async write(project: ProjectConfig): Promise<void> {
    await invokeCommand<void>("write_project", { project });
  }

  async delete(projectId: string): Promise<void> {
    await invokeCommand<void>("delete_project", { projectId });
  }
}

function mediaUnavailable(operation: string): never {
  throw new UnsupportedOperationError(
    operation,
    "desktop",
    "The native media engine is not included in this build (src-tauri has no Rust backend yet). Browser-safe media features remain available in the web build.",
  );
}

class DesktopMediaService implements MediaService {
  getCapabilities(): MediaCapabilities {
    return {
      preview: false,
      trim: false,
      overlay: false,
      watermark: false,
      audio: false,
      export: false,
      metadata: false,
      thumbnails: false,
      nativePicker: false,
      revealInFolder: false,
    };
  }

  isAvailable(): boolean {
    return false;
  }

  async pickSources(_options: MediaPickerOptions): Promise<MediaSource[]> {
    mediaUnavailable("media.pickSources");
  }

  async registerFiles(_files: File[]): Promise<MediaSource[]> {
    mediaUnavailable("media.registerFiles");
  }

  async readHeader(_source: MediaSource, _length: number): Promise<Uint8Array> {
    mediaUnavailable("media.readHeader");
  }

  async probe(
    _source: MediaSource,
    _options?: MediaProbeOptions,
  ): Promise<MediaProbeResult> {
    mediaUnavailable("media.probe");
  }

  async generateThumbnail(
    _source: MediaSource,
    _options?: ThumbnailOptions,
  ): Promise<Uint8Array | null> {
    mediaUnavailable("media.generateThumbnail");
  }

  async copyToWorkspace(
    _source: MediaSource,
    _targetPath: string,
    _options?: MediaCopyOptions,
  ): Promise<void> {
    mediaUnavailable("media.copyToWorkspace");
  }

  async createPreviewUrl(_reference: MediaReference): Promise<string | null> {
    return null;
  }

  releasePreviewUrl(_url: string): void {
    // No native preview URLs are created by this build.
  }

  async checkAvailability(_reference: MediaReference): Promise<MediaAvailability> {
    return "unverified";
  }

  async revealInFolder(_reference: MediaReference): Promise<boolean> {
    return false;
  }
}

class DesktopExportService implements ExportService {
  private cachedAvailable = false;

  isAvailable(): boolean {
    return this.cachedAvailable;
  }

  async getCapabilities(): Promise<ExportCapabilities> {
    try {
      const capabilities = await invokeCommand<ExportCapabilities>("export_capabilities");
      this.cachedAvailable = capabilities.available;
      return capabilities;
    } catch {
      this.cachedAvailable = false;
      return {
        available: false,
        ffmpegInstalled: false,
        ffprobeInstalled: false,
        supportedFormats: [],
        reason: "Desktop Tauri export backend is not compiled or FFmpeg is missing.",
      };
    }
  }

  async pickDestination(
    defaultFilename: string,
    format: ExportFormat,
  ): Promise<string | null> {
    return invokeCommand<string | null>("pick_export_destination", {
      defaultFilename,
      format,
    });
  }

  async start(request: ExportRequest): Promise<JobHandle> {
    const capabilities = await this.getCapabilities();
    if (!capabilities.available) {
      throw new UnsupportedOperationError(
        "exports.start",
        "desktop",
        capabilities.reason ??
          `Local FFmpeg rendering is unavailable (${APP_CONFIG.name}).`,
      );
    }
    let renderPlan = request.renderPlan ?? null;
    if (!renderPlan && request.composition && request.mediaItems && request.destination) {
      const composition = await compositionWithAudioFlags(
        request.composition,
        request.mediaItems,
        request.workspaceRoot,
      );
      renderPlan = buildRenderPlan({
        composition,
        mediaItems: request.mediaItems,
        outputPath: request.destination,
        workspaceRoot: request.workspaceRoot,
      });
    }
    return invokeCommand<JobHandle>("start_export", {
      request,
      renderPlan,
    });
  }

  async getProgress(jobId: string): Promise<ExportProgress | null> {
    return invokeCommand<ExportProgress | null>("get_export_progress", { jobId });
  }

  async cancel(jobId: string): Promise<void> {
    await invokeCommand<void>("cancel_export", { jobId });
  }

  async openOutputLocation(path: string): Promise<boolean> {
    return invokeCommand<boolean>("open_output_location", { path });
  }
}
