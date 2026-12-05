import { APP_CONFIG } from "@/config/app";
import {
  UnsafePathError,
  joinWorkspacePath,
  relativeToWorkspace,
} from "@/lib/utilities/path";
import type { FileEntry } from "@/types";

export const OPFS_WORKSPACE_ROOT = `browser://opfs/${APP_CONFIG.workspaceRootFolder}`;
export const FSA_ROOT_PREFIX = "browser://fsa/";

const HANDLE_DB_NAME = "video-studio-browser";
const HANDLE_STORE = "workspace-handles";
const WORKSPACE_HANDLE_KEY = "last-directory";

type PermissionMode = "read" | "readwrite";

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    mode?: PermissionMode;
  }) => Promise<FileSystemDirectoryHandle>;
}

interface WritableFile {
  write(data: string | Uint8Array | Blob): Promise<void>;
  close(): Promise<void>;
}

interface WritableFileHandle {
  createWritable(): Promise<WritableFile>;
}

export class BrowserStorageError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = "BrowserStorageError";
    this.cause = cause;
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof DOMException && error.name === "NotFoundError";
}

function isPermissionError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "NotAllowedError";
}

function openHandleDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const request = indexedDB.open(HANDLE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(HANDLE_STORE)) {
        db.createObjectStore(HANDLE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function runHandleTransaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  const db = await openHandleDatabase();
  if (!db) {
    return null;
  }
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(HANDLE_STORE, mode);
      const request = action(transaction.objectStore(HANDLE_STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      transaction.oncomplete = () => db.close();
      transaction.onerror = () => resolve(null);
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await runHandleTransaction("readwrite", (store) =>
    store.put(handle, WORKSPACE_HANDLE_KEY),
  );
}

async function loadDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  const handle = await runHandleTransaction<FileSystemDirectoryHandle>("readonly", (store) =>
    store.get(WORKSPACE_HANDLE_KEY),
  );
  return handle ?? null;
}

async function clearDirectoryHandle(): Promise<void> {
  await runHandleTransaction("readwrite", (store) => store.delete(WORKSPACE_HANDLE_KEY));
}

async function queryPermission(
  handle: FileSystemHandle,
  mode: PermissionMode,
): Promise<PermissionState> {
  const query = (
    handle as FileSystemHandle & {
      queryPermission?: (options: { mode: PermissionMode }) => Promise<PermissionState>;
    }
  ).queryPermission;
  if (!query) {
    return "granted";
  }
  try {
    return await query.call(handle, { mode });
  } catch {
    return "denied";
  }
}

async function requestPermission(
  handle: FileSystemHandle,
  mode: PermissionMode,
): Promise<PermissionState> {
  const request = (
    handle as FileSystemHandle & {
      requestPermission?: (options: { mode: PermissionMode }) => Promise<PermissionState>;
    }
  ).requestPermission;
  if (!request) {
    return "granted";
  }
  try {
    return await request.call(handle, { mode });
  } catch {
    return "denied";
  }
}

function splitSegments(relativePath: string): string[] {
  return relativePath.split("/").filter(Boolean);
}

/**
 * Browser-backed workspace runtime built on OPFS, with optional File System
 * Access directory handles. Handles stay in IndexedDB; file paths never leave
 * the browser sandbox.
 */
export class BrowserRuntime {
  canUseOpfs(): boolean {
    if (typeof navigator === "undefined") {
      return false;
    }
    const storage = navigator.storage;
    return typeof storage?.getDirectory === "function";
  }

  canUseDirectoryPicker(): boolean {
    if (typeof window === "undefined") {
      return false;
    }
    return typeof (window as DirectoryPickerWindow).showDirectoryPicker === "function";
  }

  async hasPersistedDirectoryHandle(): Promise<boolean> {
    const handle = await loadDirectoryHandle();
    if (!handle) {
      return false;
    }
    return (await queryPermission(handle, "readwrite")) === "granted";
  }

  async getPersistedDirectoryName(): Promise<string | null> {
    const handle = await loadDirectoryHandle();
    if (!handle) {
      return null;
    }
    if ((await queryPermission(handle, "readwrite")) !== "granted") {
      return null;
    }
    return handle.name.replace(/[/\\]/g, "-") || APP_CONFIG.workspaceRootFolder;
  }

  async pickDirectory(): Promise<FileSystemDirectoryHandle | null> {
    if (typeof window === "undefined") {
      return null;
    }
    const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
    if (!picker) {
      return null;
    }
    const handle = await picker({ mode: "readwrite" });
    const permission = await requestPermission(handle, "readwrite");
    if (permission !== "granted") {
      throw new BrowserStorageError(
        "Write permission for the selected folder was not granted.",
      );
    }
    await saveDirectoryHandle(handle);
    return handle;
  }

  async forgetDirectory(): Promise<void> {
    await clearDirectoryHandle();
  }

  isWorkspacePath(path: string): boolean {
    return path.startsWith(OPFS_WORKSPACE_ROOT) || path.startsWith(FSA_ROOT_PREFIX);
  }

  async prepareWorkspaceRoot(path: string): Promise<FileSystemDirectoryHandle> {
    return this.getRootHandle(path, true);
  }

  private async getRootHandle(
    rootPath: string,
    create: boolean,
  ): Promise<FileSystemDirectoryHandle> {
    if (rootPath.startsWith(FSA_ROOT_PREFIX)) {
      const handle = await loadDirectoryHandle();
      if (!handle) {
        throw new BrowserStorageError(
          "The browser workspace folder is no longer available. Select a folder again.",
        );
      }
      if ((await queryPermission(handle, "readwrite")) !== "granted") {
        throw new BrowserStorageError(
          "The browser workspace folder needs permission again. Select it from settings.",
        );
      }
      return handle;
    }

    if (!this.canUseOpfs()) {
      throw new BrowserStorageError(
        "This browser does not support persistent local storage (OPFS).",
      );
    }
    const storage = navigator.storage;
    const originRoot = await storage.getDirectory?.();
    if (!originRoot) {
      throw new BrowserStorageError("Unable to open browser storage.");
    }
    return originRoot.getDirectoryHandle(APP_CONFIG.workspaceRootFolder, { create });
  }

  private async getDirectoryHandle(
    rootPath: string,
    relativePath: string,
    create: boolean,
  ): Promise<FileSystemDirectoryHandle> {
    let handle = await this.getRootHandle(rootPath, create);
    for (const segment of splitSegments(relativePath)) {
      handle = await handle.getDirectoryHandle(segment, { create });
    }
    return handle;
  }

  private async getFileHandle(
    fullPath: string,
    create: boolean,
  ): Promise<FileSystemFileHandle> {
    const { rootPath, relativePath } = this.splitWorkspacePath(fullPath);
    const segments = splitSegments(relativePath);
    const fileName = segments.pop();
    if (!fileName) {
      throw new UnsafePathError(fullPath);
    }
    const parent = await this.getDirectoryHandle(rootPath, segments.join("/"), create);
    return parent.getFileHandle(fileName, { create });
  }

  splitWorkspacePath(fullPath: string): { rootPath: string; relativePath: string } {
    if (fullPath.startsWith(OPFS_WORKSPACE_ROOT)) {
      return {
        rootPath: OPFS_WORKSPACE_ROOT,
        relativePath: relativeToWorkspace(OPFS_WORKSPACE_ROOT, fullPath),
      };
    }
    if (fullPath.startsWith(FSA_ROOT_PREFIX)) {
      const rest = fullPath.slice(FSA_ROOT_PREFIX.length);
      const slash = rest.indexOf("/");
      const rootPath =
        slash === -1 ? fullPath : `${FSA_ROOT_PREFIX}${rest.slice(0, slash)}`;
      return {
        rootPath,
        relativePath: slash === -1 ? "" : relativeToWorkspace(rootPath, fullPath),
      };
    }
    throw new UnsafePathError(fullPath);
  }

  async directoryExists(path: string): Promise<boolean> {
    if (path === OPFS_WORKSPACE_ROOT) {
      if (!this.canUseOpfs()) {
        return false;
      }
      try {
        await this.getRootHandle(path, false);
        return true;
      } catch {
        return false;
      }
    }
    if (path.startsWith(FSA_ROOT_PREFIX) && !path.includes("/", FSA_ROOT_PREFIX.length)) {
      return (await loadDirectoryHandle()) !== null;
    }
    try {
      const { rootPath, relativePath } = this.splitWorkspacePath(path);
      await this.getDirectoryHandle(rootPath, relativePath, false);
      return true;
    } catch {
      return false;
    }
  }

  async fileExists(path: string): Promise<boolean> {
    try {
      const handle = await this.getFileHandle(path, false);
      return handle.kind === "file";
    } catch {
      return false;
    }
  }

  async exists(path: string): Promise<boolean> {
    return (await this.directoryExists(path)) || (await this.fileExists(path));
  }

  async ensureDirectory(path: string): Promise<void> {
    const { rootPath, relativePath } = this.splitWorkspacePath(path);
    await this.getDirectoryHandle(rootPath, relativePath, true);
  }

  async listDirectory(path: string): Promise<FileEntry[]> {
    const { rootPath, relativePath } = this.splitWorkspacePath(path);
    const directory = await this.getDirectoryHandle(rootPath, relativePath, false);
    const entries: FileEntry[] = [];
    for await (const [name, handle] of directory.entries()) {
      const entryPath = `${path.replace(/\/+$/, "")}/${name}`;
      if (handle.kind === "directory") {
        entries.push({ name, path: entryPath, kind: "directory" });
      } else {
        const file = await (handle as FileSystemFileHandle).getFile();
        entries.push({ name, path: entryPath, kind: "file", sizeBytes: file.size });
      }
    }
    return entries.sort((a, b) => a.name.localeCompare(b.name));
  }

  async getFile(path: string): Promise<File> {
    const handle = await this.getFileHandle(path, false);
    return handle.getFile();
  }

  async readTextFile(path: string): Promise<string> {
    const file = await this.getFile(path);
    return file.text();
  }

  async readBinaryFile(path: string): Promise<Uint8Array> {
    const file = await this.getFile(path);
    return new Uint8Array(await file.arrayBuffer());
  }

  async writeData(path: string, data: string | Uint8Array | Blob): Promise<void> {
    const handle = await this.getFileHandle(path, true);
    const writableHandle = handle as unknown as WritableFileHandle;
    if (typeof writableHandle.createWritable !== "function") {
      throw new BrowserStorageError(
        "This browser cannot write files to the local workspace.",
      );
    }
    const writable = await writableHandle.createWritable();
    try {
      await writable.write(data);
    } finally {
      await writable.close();
    }
  }

  async writeTextFile(path: string, contents: string): Promise<void> {
    await this.writeData(path, contents);
  }

  async writeBinaryFile(path: string, data: Uint8Array): Promise<void> {
    await this.writeData(path, data);
  }

  async copyFile(fromPath: string, toPath: string): Promise<void> {
    const source = await this.getFile(fromPath);
    await this.writeData(toPath, source);
  }

  async deleteEntry(path: string): Promise<void> {
    const { rootPath, relativePath } = this.splitWorkspacePath(path);
    const segments = splitSegments(relativePath);
    const name = segments.pop();
    if (!name) {
      throw new UnsafePathError(path);
    }
    try {
      const parent = await this.getDirectoryHandle(rootPath, segments.join("/"), false);
      await parent.removeEntry(name, { recursive: true });
    } catch (error) {
      if (isNotFound(error)) {
        return;
      }
      if (isPermissionError(error)) {
        throw new BrowserStorageError("Permission to delete workspace files was denied.");
      }
      throw error;
    }
  }

  async createObjectUrl(path: string): Promise<string> {
    const file = await this.getFile(path);
    return URL.createObjectURL(file);
  }
}

export const browserRuntime = new BrowserRuntime();

let activeWorkspaceRoot = OPFS_WORKSPACE_ROOT;

export function setActiveBrowserWorkspaceRoot(rootPath: string): void {
  activeWorkspaceRoot = rootPath;
}

export function getActiveBrowserWorkspaceRoot(): string {
  return activeWorkspaceRoot;
}

export async function withWorkspaceRoot<T>(
  rootPath: string,
  action: (runtime: BrowserRuntime) => Promise<T>,
): Promise<T> {
  await browserRuntime.prepareWorkspaceRoot(rootPath);
  return action(browserRuntime);
}

export function workspacePath(rootPath: string, relativePath: string): string {
  return joinWorkspacePath(rootPath, relativePath);
}
