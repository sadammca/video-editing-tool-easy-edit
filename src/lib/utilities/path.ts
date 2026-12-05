/**
 * Workspace path helpers. All workspace-relative paths are POSIX-style and must
 * never escape the workspace root.
 */

export class UnsafePathError extends Error {
  constructor(path: string) {
    super(`Unsafe workspace path: "${path}"`);
    this.name = "UnsafePathError";
  }
}

export function normalizeSlashes(value: string): string {
  return value.replace(/\\/g, "/");
}

function normalizeSegments(value: string): string[] {
  return normalizeSlashes(value)
    .split("/")
    .filter((segment) => segment.length > 0 && segment !== ".");
}

/** True when the path is relative, non-empty and free of traversal segments. */
export function isSafeRelativePath(value: string): boolean {
  if (!value || value.includes("\u0000")) {
    return false;
  }
  const normalized = normalizeSlashes(value);
  if (normalized.startsWith("/") || /^[a-zA-Z]:\//.test(normalized)) {
    return false;
  }
  if (normalized.startsWith("../") || normalized === ".." || normalized.includes("/../")) {
    return false;
  }
  const segments = normalizeSegments(normalized);
  return segments.length > 0 && segments.every((segment) => segment !== "..");
}

export function assertSafeRelativePath(value: string): string {
  if (!isSafeRelativePath(value)) {
    throw new UnsafePathError(value);
  }
  return normalizeSegments(value).join("/");
}

export function joinWorkspacePath(rootPath: string, relativePath: string): string {
  const root = normalizeSlashes(rootPath).replace(/\/+$/, "");
  if (!relativePath) {
    return root;
  }
  return `${root}/${assertSafeRelativePath(relativePath)}`;
}

/**
 * Strip the workspace root from a full workspace path. Returns an empty string
 * for the root itself and throws when the path is outside the workspace.
 */
export function relativeToWorkspace(rootPath: string, fullPath: string): string {
  const root = normalizeSlashes(rootPath).replace(/\/+$/, "");
  const full = normalizeSlashes(fullPath).replace(/\/+$/, "");
  if (full === root) {
    return "";
  }
  if (!full.startsWith(`${root}/`)) {
    throw new UnsafePathError(fullPath);
  }
  return assertSafeRelativePath(full.slice(root.length + 1));
}

export function fileNameFromPath(path: string): string {
  const normalized = normalizeSlashes(path).replace(/\/+$/, "");
  const segments = normalized.split("/");
  return segments[segments.length - 1] ?? normalized;
}

export function extensionOf(name: string): string {
  const normalized = normalizeSlashes(name);
  const base = normalized.split("/").pop() ?? normalized;
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) {
    return "";
  }
  return base.slice(dot + 1).toLowerCase();
}

export function sanitizeExtension(extension: string): string {
  const cleaned = extension.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleaned || cleaned.length > 8) {
    throw new UnsafePathError(extension);
  }
  return cleaned;
}
