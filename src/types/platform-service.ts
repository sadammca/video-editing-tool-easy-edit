import type { ExportService } from "./export";
import type { FileService } from "./files";
import type { MediaService } from "./media";
import type { AppInfo, PlatformCapabilities, PlatformInfo } from "./platform";
import type { ProjectStore } from "./project";
import type { WorkspaceService } from "./workspace";

/**
 * Aggregate platform boundary consumed by the UI.
 * Components and features depend on this interface, never on Tauri directly.
 */
export interface PlatformService {
  readonly info: PlatformInfo;
  readonly capabilities: PlatformCapabilities;
  readonly workspace: WorkspaceService;
  readonly files: FileService;
  readonly projects: ProjectStore;
  readonly media: MediaService;
  readonly exports: ExportService;
  /** Retrieve application version details from the active runtime. */
  getAppInfo(): Promise<AppInfo>;
}
