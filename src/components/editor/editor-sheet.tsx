"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Overlay panel used on tablet/mobile for the inspector and media library.
 * Desktop layouts render those panels inline instead.
 */
export function EditorSheet({
  open,
  title,
  onClose,
  placement = "bottom",
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  placement?: "bottom" | "right";
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[var(--z-overlay)] flex"
      role="presentation"
      data-editor-sheet={title}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/60"
        aria-label="Close panel"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "relative z-[1] flex flex-col border border-border bg-sidebar shadow-lg",
          placement === "bottom"
            ? "mt-auto max-h-[70dvh] w-full rounded-t-xl safe-pb"
            : "ml-auto h-full w-[min(100%,20rem)] border-l",
        )}
      >
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            {title}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="touch-target h-8 w-8"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
