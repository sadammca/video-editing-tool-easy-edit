"use client";

import { Clapperboard, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { APP_CONFIG } from "@/config/app";

export function ExportHeader({
  onClose,
  closeDisabled,
}: {
  onClose: () => void;
  closeDisabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[color:var(--export-border)] pb-4">
      <div className="flex min-w-0 items-start gap-3">
        <div
          className="export-glow-ring mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--export-border)] bg-[color:var(--export-card)]"
          aria-hidden
        >
          <Clapperboard className="h-5 w-5 text-[color:var(--export-primary)]" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[color:var(--export-primary)]">
            {APP_CONFIG.name}
          </p>
          <DialogTitle className="text-xl font-semibold tracking-tight text-[color:var(--export-text)]">
            Export Video
          </DialogTitle>
          <DialogDescription
            id="export-description"
            className="text-sm text-[color:var(--export-text-secondary)]"
          >
            Render your video locally. Nothing is uploaded to any server.
          </DialogDescription>
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="shrink-0 text-[color:var(--export-text-secondary)] hover:text-[color:var(--export-text)]"
        onClick={onClose}
        aria-label="Close"
        disabled={closeDisabled}
      >
        <X className="h-4 w-4" aria-hidden />
      </Button>
    </div>
  );
}
