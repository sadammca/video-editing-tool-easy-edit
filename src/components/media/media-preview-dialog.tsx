"use client";
/* eslint-disable react-hooks/set-state-in-effect -- preview URLs are created and
 * released in sync with the open dialog. */

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePlatform } from "@/hooks/use-platform";
import type { MediaReference } from "@/types";

export function MediaPreviewDialog({
  reference,
  open,
  onOpenChange,
}: {
  reference: MediaReference | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { service } = usePlatform();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !reference || !service) {
      setUrl(null);
      setError(null);
      return;
    }
    let active = true;
    let created: string | null = null;
    setLoading(true);
    setError(null);
    void service.media
      .createPreviewUrl(reference)
      .then((next) => {
        if (!active) {
          if (next) service.media.releasePreviewUrl(next);
          return;
        }
        created = next;
        setUrl(next);
        if (!next) {
          setError("A local preview could not be created for this file.");
        }
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "A local preview could not be created.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (created) service.media.releasePreviewUrl(created);
    };
  }, [open, reference, service]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-8">
            {reference?.name ?? "Media preview"}
          </DialogTitle>
          <DialogDescription>
            Previewed directly from the local workspace. Nothing is uploaded.
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-48 items-center justify-center rounded-md border border-border bg-black/40 p-2">
          {loading ? (
            <span className="flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading preview…
            </span>
          ) : error ? (
            <p role="alert" className="max-w-md text-center text-sm text-text-muted">
              {error}
            </p>
          ) : url && reference ? (
            reference.kind === "video" ? (
              <video
                key={url}
                src={url}
                controls
                autoPlay
                className="max-h-[60vh] w-full rounded"
                aria-label={`Preview of ${reference.name}`}
              />
            ) : reference.kind === "audio" ? (
              <audio
                key={url}
                src={url}
                controls
                autoPlay
                className="w-full"
                aria-label={`Preview of ${reference.name}`}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- local workspace object URL.
              <img
                src={url}
                alt={`Preview of ${reference.name}`}
                className="max-h-[60vh] max-w-full rounded object-contain"
              />
            )
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
