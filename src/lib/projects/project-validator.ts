import { validateComposition } from "@/lib/composition/validation";
import { isSafeRelativePath } from "@/lib/utilities/path";
import { COMPOSITION_SCHEMA_VERSION } from "@/types/composition";
import { PROJECT_SCHEMA_VERSION, type ProjectConfig } from "@/types";

export interface ProjectValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  schemaVersion: number | null;
  unsupportedVersion: boolean;
}

const MAX_SUPPORTED_COMPOSITION_SCHEMA = COMPOSITION_SCHEMA_VERSION;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function containsBinaryDataUrl(items: unknown[]): boolean {
  return items.some((item) => {
    if (!isRecord(item)) return false;
    const sourcePath = typeof item.sourcePath === "string" ? item.sourcePath : "";
    const relativePath = typeof item.relativePath === "string" ? item.relativePath : "";
    return sourcePath.startsWith("data:") || relativePath.startsWith("data:");
  });
}

/**
 * Validate a parsed project JSON payload before opening or writing it.
 */
export function validateProjectConfig(raw: unknown): ProjectValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isRecord(raw)) {
    return {
      valid: false,
      errors: ["Project payload must be a JSON object."],
      warnings,
      schemaVersion: null,
      unsupportedVersion: false,
    };
  }

  const rawSchema =
    typeof raw.schemaVersion === "number" ? raw.schemaVersion : null;
  const unsupportedVersion =
    rawSchema !== null && (rawSchema < 0 || rawSchema > PROJECT_SCHEMA_VERSION);

  if (rawSchema === null) {
    warnings.push("Missing schemaVersion; project will be migrated from legacy v1.");
  } else if (unsupportedVersion) {
    errors.push(
      `Unsupported project schema version ${rawSchema} (supported up to v${PROJECT_SCHEMA_VERSION}).`,
    );
  }

  if (typeof raw.id !== "string" || !isSafeRelativePath(raw.id)) {
    errors.push("Project id is missing or contains unsafe path characters.");
  }

  if (typeof raw.name !== "string" || raw.name.trim().length === 0) {
    errors.push("Project name is required.");
  }

  if (raw.settings !== undefined) {
    if (!isRecord(raw.settings)) {
      errors.push("Project settings must be an object.");
    } else {
      const { width, height, fps } = raw.settings;
      if (typeof width !== "number" || !Number.isFinite(width) || width <= 0) {
        errors.push("Project settings.width must be a positive number.");
      }
      if (typeof height !== "number" || !Number.isFinite(height) || height <= 0) {
        errors.push("Project settings.height must be a positive number.");
      }
      if (typeof fps !== "number" || !Number.isFinite(fps) || fps <= 0) {
        errors.push("Project settings.fps must be a positive number.");
      }
    }
  }

  if (raw.mediaItems !== undefined) {
    if (!Array.isArray(raw.mediaItems)) {
      errors.push("mediaItems must be an array.");
    } else if (containsBinaryDataUrl(raw.mediaItems)) {
      errors.push("mediaItems must store media references only, never embedded data URLs.");
    }
  }

  if (raw.status !== undefined && raw.status !== "active" && raw.status !== "archived") {
    errors.push(`Invalid project status "${String(raw.status)}".`);
  }

  if (raw.composition !== undefined) {
    if (!isRecord(raw.composition)) {
      errors.push("Project composition must be an object.");
    } else {
      const compSchema =
        typeof raw.composition.schemaVersion === "number"
          ? raw.composition.schemaVersion
          : null;
      if (compSchema !== null && compSchema > MAX_SUPPORTED_COMPOSITION_SCHEMA) {
        errors.push(
          `Unsupported composition schema version ${compSchema}.`,
        );
      } else {
        try {
          const mediaItems = Array.isArray(raw.mediaItems)
            ? (raw.mediaItems as ProjectConfig["mediaItems"])
            : [];
          const compositionCheck = validateComposition(
            raw.composition as unknown as NonNullable<ProjectConfig["composition"]>,
            mediaItems ?? [],
          );
          for (const warning of compositionCheck.warnings) {
            warnings.push(warning.message);
          }
        } catch {
          warnings.push("Composition structure will be normalized on load.");
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    schemaVersion: rawSchema,
    unsupportedVersion,
  };
}

export function computeChecksum(contents: string): string {
  // Deterministic 32-bit FNV-1a checksum encoded as 8-char hex + byte length for fast local integrity checks.
  let hash = 0x811c9dc5;
  for (let i = 0; i < contents.length; i += 1) {
    hash ^= contents.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16).padStart(8, "0")}-${contents.length}`;
}
