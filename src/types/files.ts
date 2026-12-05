export type FileEntryKind = "file" | "directory";

export interface FileEntry {
  name: string;
  path: string;
  kind: FileEntryKind;
  sizeBytes?: number;
}

/**
 * Filesystem operations exposed to the UI through the platform adapter.
 * Desktop implementations must confine paths to the active workspace.
 */
export interface FileService {
  exists(path: string): Promise<boolean>;
  listDirectory(path: string): Promise<FileEntry[]>;
  readTextFile(path: string): Promise<string>;
  writeTextFile(path: string, contents: string): Promise<void>;
  readBinaryFile(path: string): Promise<Uint8Array>;
  writeBinaryFile(path: string, data: Uint8Array): Promise<void>;
  /** Copy within the workspace. Implementations must reject outside paths. */
  copyFile(fromPath: string, toPath: string): Promise<void>;
  deleteEntry(path: string): Promise<void>;
  ensureDirectory(path: string): Promise<void>;
}
