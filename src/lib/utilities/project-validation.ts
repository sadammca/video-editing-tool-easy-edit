import type { ProjectDraft, ProjectValidationResult } from "@/features/projects/types";

export const PROJECT_NAME_MAX_LENGTH = 80;

const ILLEGAL_PATH_CHARS = /[<>:"/\\|?*\u0000-\u001f]/;

/**
 * Validate a project creation draft. Pure and framework-agnostic so it can be
 * unit tested and reused by both the dialog and future persistence layer.
 */
export function validateProjectDraft(draft: ProjectDraft): ProjectValidationResult {
  const errors: ProjectValidationResult["errors"] = {};
  const name = draft.name.trim();

  if (!name) {
    errors.name = "Project name is required.";
  } else if (name.length > PROJECT_NAME_MAX_LENGTH) {
    errors.name = `Project name must be ${PROJECT_NAME_MAX_LENGTH} characters or fewer.`;
  } else if (ILLEGAL_PATH_CHARS.test(name)) {
    errors.name = "Project name cannot contain path or control characters.";
  }

  if (draft.location !== undefined && draft.location.includes("\u0000")) {
    errors.location = "Project location contains invalid characters.";
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Compute output dimensions from an aspect ratio label and a short-edge
 * resolution. Both dimensions are rounded to even values for video encoders.
 */
export function computeDimensions(aspectRatio: string, shortEdge: number): {
  width: number;
  height: number;
} {
  const [wRaw, hRaw] = aspectRatio.split(":");
  const w = Number(wRaw) || 16;
  const h = Number(hRaw) || 9;
  const landscape = w >= h;

  const longEdge = Math.round((shortEdge * Math.max(w, h)) / Math.min(w, h));
  const even = (value: number) => (value % 2 === 0 ? value : value + 1);

  return landscape
    ? { width: even(longEdge), height: even(shortEdge) }
    : { width: even(shortEdge), height: even(longEdge) };
}
