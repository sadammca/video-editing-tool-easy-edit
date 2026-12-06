"use client";

import { AlertTriangle, CheckCircle2, Link2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { CompositionValidationIssue } from "@/types/composition";

export function ProjectValidation({
  errors,
  warnings,
  onLocateMissingMedia,
  onRemoveInvalidReference,
}: {
  errors: CompositionValidationIssue[];
  warnings: CompositionValidationIssue[];
  onLocateMissingMedia?: () => void;
  onRemoveInvalidReference?: (clipId: string) => void;
}) {
  const hasMissing = errors.some(
    (issue) => issue.code === "missing-media" || issue.code === "missing-media-reference",
  );
  const removable = errors.filter((issue) => issue.clipId);

  return (
    <div className="export-card space-y-2 p-3 text-xs">
      <p className="font-medium text-[color:var(--export-text-secondary)]">Project validation</p>
      {errors.length === 0 ? (
        <p className="flex items-center gap-1.5 text-[color:var(--export-success)]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          No blocking problems found.
        </p>
      ) : (
        <ul className="space-y-1.5 text-[color:var(--export-error)]" role="list">
          {errors.slice(0, 8).map((issue) => (
            <li
              key={`${issue.code}-${issue.clipId ?? issue.message}`}
              className="flex items-start gap-2"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">{issue.message}</span>
              {issue.clipId && onRemoveInvalidReference ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 shrink-0 px-1.5 text-[10px] text-[color:var(--export-error)]"
                  onClick={() => onRemoveInvalidReference(issue.clipId!)}
                >
                  <Trash2 className="h-3 w-3" aria-hidden />
                  Remove
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {warnings.slice(0, 4).map((issue) => (
        <p
          key={`${issue.code}-${issue.message}`}
          className="flex items-start gap-1.5 text-[color:var(--export-warning)]"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {issue.message}
        </p>
      ))}

      {hasMissing && onLocateMissingMedia ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-1 border-[color:var(--export-warning)] text-[color:var(--export-warning)]"
          onClick={onLocateMissingMedia}
        >
          <Link2 className="h-3.5 w-3.5" aria-hidden />
          Locate Missing Media
        </Button>
      ) : null}

      {removable.length > 0 && !hasMissing ? (
        <p className="text-[10px] text-[color:var(--export-text-secondary)]">
          Remove Invalid Reference actions preserve the rest of the timeline.
        </p>
      ) : null}
    </div>
  );
}
