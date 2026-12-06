"use client";

import { Button } from "@/components/ui/button";

export function ExportConfirmation({
  title,
  description,
  confirmLabel,
  cancelLabel = "Continue Exporting",
  onConfirm,
  onCancel,
  busy,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <div
      className="export-card space-y-3 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="export-confirm-title"
      aria-describedby="export-confirm-desc"
    >
      <div>
        <p id="export-confirm-title" className="text-sm font-semibold text-[color:var(--export-text)]">
          {title}
        </p>
        <p
          id="export-confirm-desc"
          className="mt-1 text-xs text-[color:var(--export-text-secondary)]"
        >
          {description}
        </p>
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button type="button" variant="destructive" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
