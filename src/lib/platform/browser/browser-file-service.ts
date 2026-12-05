import type { FileEntry, FileService } from "@/types";

import { browserRuntime } from "./browser-runtime";

export class BrowserFileService implements FileService {
  exists(path: string): Promise<boolean> {
    return browserRuntime.exists(path);
  }

  listDirectory(path: string): Promise<FileEntry[]> {
    return browserRuntime.listDirectory(path);
  }

  readTextFile(path: string): Promise<string> {
    return browserRuntime.readTextFile(path);
  }

  writeTextFile(path: string, contents: string): Promise<void> {
    return browserRuntime.writeTextFile(path, contents);
  }

  readBinaryFile(path: string): Promise<Uint8Array> {
    return browserRuntime.readBinaryFile(path);
  }

  writeBinaryFile(path: string, data: Uint8Array): Promise<void> {
    return browserRuntime.writeBinaryFile(path, data);
  }

  copyFile(fromPath: string, toPath: string): Promise<void> {
    return browserRuntime.copyFile(fromPath, toPath);
  }

  deleteEntry(path: string): Promise<void> {
    return browserRuntime.deleteEntry(path);
  }

  ensureDirectory(path: string): Promise<void> {
    return browserRuntime.ensureDirectory(path);
  }
}
