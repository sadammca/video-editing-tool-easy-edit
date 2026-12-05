import type { FileEntry, FileService } from "@/types";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function normalize(path: string): string {
  return path.replace(/\/+$/, "");
}

export class MemoryFileService implements FileService {
  readonly files = new Map<string, Uint8Array>();
  readonly directories = new Set<string>();

  constructor(rootPaths: string[] = []) {
    for (const path of rootPaths) {
      this.ensureDirectorySync(path);
    }
  }

  private ensureDirectorySync(path: string): void {
    const normalized = normalize(path);
    this.directories.add(normalized);
    const segments = normalized.split("/");
    if (normalized.startsWith("browser://")) {
      const prefix = segments.slice(0, 3).join("/");
      this.directories.add(prefix);
      for (let index = 4; index <= segments.length; index += 1) {
        this.directories.add(segments.slice(0, index).join("/"));
      }
      return;
    }
    for (let index = 1; index <= segments.length; index += 1) {
      this.directories.add(segments.slice(0, index).join("/"));
    }
  }

  async exists(path: string): Promise<boolean> {
    const normalized = normalize(path);
    return this.files.has(normalized) || this.directories.has(normalized);
  }

  async listDirectory(path: string): Promise<FileEntry[]> {
    const normalized = normalize(path);
    const prefix = `${normalized}/`;
    const entries = new Map<string, FileEntry>();
    for (const file of this.files.keys()) {
      if (file.startsWith(prefix)) {
        const rest = file.slice(prefix.length);
        const name = rest.split("/")[0] ?? rest;
        entries.set(name, {
          name,
          path: `${normalized}/${name}`,
          kind: rest.includes("/") ? "directory" : "file",
          sizeBytes: rest.includes("/") ? undefined : this.files.get(file)?.byteLength,
        });
      }
    }
    for (const directory of this.directories) {
      if (directory.startsWith(prefix) && directory !== normalized) {
        const rest = directory.slice(prefix.length);
        const name = rest.split("/")[0] ?? rest;
        entries.set(name, {
          name,
          path: `${normalized}/${name}`,
          kind: "directory",
        });
      }
    }
    return Array.from(entries.values());
  }

  async readTextFile(path: string): Promise<string> {
    return decoder.decode(await this.readBinaryFile(path));
  }

  async writeTextFile(path: string, contents: string): Promise<void> {
    await this.writeBinaryFile(path, encoder.encode(contents));
  }

  async readBinaryFile(path: string): Promise<Uint8Array> {
    const value = this.files.get(normalize(path));
    if (!value) throw new Error(`Missing file: ${path}`);
    return new Uint8Array(value);
  }

  async writeBinaryFile(path: string, data: Uint8Array): Promise<void> {
    const normalized = normalize(path);
    this.files.set(normalized, new Uint8Array(data));
    const parent = normalized.split("/").slice(0, -1).join("/");
    if (parent) this.ensureDirectorySync(parent);
  }

  async copyFile(fromPath: string, toPath: string): Promise<void> {
    await this.writeBinaryFile(toPath, await this.readBinaryFile(fromPath));
  }

  async deleteEntry(path: string): Promise<void> {
    const normalized = normalize(path);
    this.files.delete(normalized);
    this.directories.delete(normalized);
    for (const file of Array.from(this.files.keys())) {
      if (file.startsWith(`${normalized}/`)) this.files.delete(file);
    }
    for (const directory of Array.from(this.directories)) {
      if (directory.startsWith(`${normalized}/`)) this.directories.delete(directory);
    }
  }

  async ensureDirectory(path: string): Promise<void> {
    this.ensureDirectorySync(path);
  }
}
