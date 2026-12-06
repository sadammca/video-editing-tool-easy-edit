"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ExportError({
  title,
  message,
  onRetry,
  onBackToSettings,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  onBackToSettings: () => void;
}) {
  return (
    <div
      role="alert"
      className="export-card space-y-3 border-[color:color-mix(in_srgb,var(--export-error)_45%,transparent)] p-4"
    >
      <div className="flex items-start gap-2 text-[color:var(--export-error)]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-1 text-xs text-[color:var(--export-text-secondary)]">{message}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {onRetry ? (
          <Button type="button" size="sm" onClick={onRetry}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Retry export
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="outline" onClick={onBackToSettings}>
          Back to settings
        </Button>
      </div>
    </div>
  );
}
