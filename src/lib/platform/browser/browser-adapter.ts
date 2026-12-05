import { APP_CONFIG } from "@/config/app";
import type {
  AppInfo,
  ExportService,
  FileService,
  MediaService,
  PlatformCapabilities,
  PlatformInfo,
  PlatformService,
  ProjectStore,
  WorkspaceService,
} from "@/types";

import { BrowserExportService } from "./browser-export-service";
import { BrowserFileService } from "./browser-file-service";
import { BrowserMediaService } from "./browser-media-service";
import { BrowserProjectStore } from "./browser-project-store";
import { browserRuntime } from "./browser-runtime";
import { BrowserWorkspaceService } from "./browser-workspace-service";

/**
 * Browser adapter. Workspaces live in origin-private storage (OPFS) or an
 * optional File System Access folder. Operations never claim native desktop
 * filesystem access. Exports render in-tab with ffmpeg.wasm.
 */
export class BrowserPlatformService implements PlatformService {
  readonly info: PlatformInfo = {
    kind: "browser",
    isDesktop: false,
    isBrowser: true,
    appVersion: APP_CONFIG.version,
  };

  readonly capabilities: PlatformCapabilities = {
    nativeFileSystem: false,
    nativeDirectoryPicker: browserRuntime.canUseDirectoryPicker(),
    ffmpeg: false,
    persistentWorkspace: browserRuntime.canUseOpfs(),
  };

  readonly workspace: WorkspaceService = new BrowserWorkspaceService();
  readonly files: FileService = new BrowserFileService();
  readonly projects: ProjectStore = new BrowserProjectStore();
  readonly media: MediaService = new BrowserMediaService();
  readonly exports: ExportService = new BrowserExportService(this.media);

  async getAppInfo(): Promise<AppInfo> {
    return { name: APP_CONFIG.name, version: APP_CONFIG.version };
  }
}
