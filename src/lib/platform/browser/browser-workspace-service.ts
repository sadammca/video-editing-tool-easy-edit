import { UnsupportedOperationError } from "@/types";
import type {
  WorkspaceInfo,
  WorkspaceService,
  WorkspaceStorageMode,
  WorkspaceValidationResult,
} from "@/types";
import {
  buildWorkspaceLayout,
  initializeWorkspaceLayout,
  inspectWorkspaceLayout,
} from "@/lib/workspace/workspace-layout";

import {
  FSA_ROOT_PREFIX,
  OPFS_WORKSPACE_ROOT,
  browserRuntime,
  setActiveBrowserWorkspaceRoot,
} from "./browser-runtime";

function workspaceInfo(
  name: string,
  rootPath: string,
  mode: WorkspaceStorageMode,
  initialized: boolean,
): WorkspaceInfo {
  return {
    name,
    rootPath,
    initialized,
    preview: true,
    mode,
    persistent: true,
  };
}

async function describeWorkspace(rootPath: string): Promise<WorkspaceInfo> {
  if (rootPath.startsWith(FSA_ROOT_PREFIX)) {
    const name = await browserRuntime.getPersistedDirectoryName();
    if (!name) {
      throw new UnsupportedOperationError(
        "workspace.folder",
        "browser",
        "The browser workspace folder is no longer available. Select it again.",
      );
    }
    return workspaceInfo(name, rootPath, "browser-fsa", false);
  }
  return workspaceInfo("Browser workspace", OPFS_WORKSPACE_ROOT, "browser-opfs", false);
}

/**
 * Browser workspace backed by OPFS by default, with an optional File System
 * Access folder selected by the user.
 */
export class BrowserWorkspaceService implements WorkspaceService {
  async selectWorkspace(): Promise<WorkspaceInfo | null> {
    if (!browserRuntime.canUseDirectoryPicker()) {
      throw new UnsupportedOperationError(
        "workspace.selectWorkspace",
        "browser",
        "This browser cannot open a local folder. The managed browser workspace is used instead.",
      );
    }
    try {
      const handle = await browserRuntime.pickDirectory();
      if (!handle) {
        return null;
      }
      const rootPath = `${FSA_ROOT_PREFIX}${handle.name.replace(/[/\\]/g, "-")}`;
      setActiveBrowserWorkspaceRoot(rootPath);
      return workspaceInfo(handle.name, rootPath, "browser-fsa", false);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return null;
      }
      throw error;
    }
  }

  async getLastWorkspace(): Promise<WorkspaceInfo | null> {
    const persistedName = await browserRuntime.getPersistedDirectoryName();
    if (persistedName) {
      const rootPath = `${FSA_ROOT_PREFIX}${persistedName}`;
      setActiveBrowserWorkspaceRoot(rootPath);
      return workspaceInfo(persistedName, rootPath, "browser-fsa", false);
    }
    if (!browserRuntime.canUseOpfs()) {
      return null;
    }
    await browserRuntime.prepareWorkspaceRoot(OPFS_WORKSPACE_ROOT);
    setActiveBrowserWorkspaceRoot(OPFS_WORKSPACE_ROOT);
    return workspaceInfo("Browser workspace", OPFS_WORKSPACE_ROOT, "browser-opfs", false);
  }

  async setLastWorkspace(path: string): Promise<void> {
    if (browserRuntime.isWorkspacePath(path)) {
      setActiveBrowserWorkspaceRoot(path);
    }
  }

  async clearLastWorkspace(): Promise<void> {
    await browserRuntime.forgetDirectory();
    setActiveBrowserWorkspaceRoot(OPFS_WORKSPACE_ROOT);
  }

  async validateWorkspace(path: string): Promise<WorkspaceValidationResult> {
    if (!browserRuntime.isWorkspacePath(path)) {
      return {
        valid: false,
        path,
        exists: false,
        initialized: false,
        issues: ["This path is not a browser workspace."],
      };
    }
    const exists = await browserRuntime.directoryExists(path);
    if (!exists) {
      return {
        valid: false,
        path,
        exists: false,
        initialized: false,
        issues: ["The browser workspace is no longer available."],
      };
    }
    const inspection = await inspectWorkspaceLayout(browserRuntime, path);
    return {
      valid: true,
      path,
      exists: true,
      initialized: inspection.initialized,
      issues: [],
    };
  }

  async initializeWorkspace(path: string): Promise<WorkspaceInfo> {
    const info = await describeWorkspace(path);
    const layout = buildWorkspaceLayout(path);
    await initializeWorkspaceLayout(browserRuntime, layout);
    setActiveBrowserWorkspaceRoot(path);
    return { ...info, initialized: true };
  }
}
