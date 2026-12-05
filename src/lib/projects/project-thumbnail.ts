import { buildProjectDirectories } from "@/lib/workspace/workspace-layout";
import type { FileService, WorkspaceLayoutPaths } from "@/types";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a deterministic local placeholder thumbnail SVG encoded as UTF-8 bytes.
 */
export function createDefaultThumbnailSvgBytes(
  projectName: string,
  width: number,
  height: number,
): Uint8Array {
  const title = escapeXml(projectName.trim().slice(0, 32) || "Video Project");
  const dimensions = `${width}x${height}`;
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">',
    '  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
    '    <stop offset="0%" stop-color="#17181d"/>',
    '    <stop offset="100%" stop-color="#252831"/>',
    "  </linearGradient></defs>",
    '  <rect width="320" height="180" fill="url(#bg)"/>',
    '  <rect x="16" y="16" width="288" height="148" rx="10" fill="none" stroke="#8b5cf6" stroke-opacity="0.45"/>',
    `  <text x="160" y="88" text-anchor="middle" fill="#f5f5f7" font-family="sans-serif" font-size="16" font-weight="600">${title}</text>`,
    `  <text x="160" y="112" text-anchor="middle" fill="#a1a1aa" font-family="monospace" font-size="11">${dimensions}</text>`,
    "</svg>",
  ].join("\n");
  return new TextEncoder().encode(svg);
}

export async function writeProjectThumbnail(
  fs: Pick<FileService, "ensureDirectory" | "writeBinaryFile">,
  layout: WorkspaceLayoutPaths,
  projectId: string,
  bytes: Uint8Array,
): Promise<string> {
  const dirs = buildProjectDirectories(layout, projectId);
  await fs.ensureDirectory(dirs.root);
  await fs.writeBinaryFile(dirs.thumbnailFile, bytes);
  return dirs.thumbnailFile;
}

export async function generatePlaceholderThumbnail(
  fs: Pick<FileService, "ensureDirectory" | "writeBinaryFile">,
  layout: WorkspaceLayoutPaths,
  projectId: string,
  projectName: string,
  width: number,
  height: number,
): Promise<string> {
  const bytes = createDefaultThumbnailSvgBytes(projectName, width, height);
  return writeProjectThumbnail(fs, layout, projectId, bytes);
}
