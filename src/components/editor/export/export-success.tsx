"use client";

import { CheckCircle2, Download, Play, RotateCcw, Share2 } from "lucide-react";

import { Button } from "@/components/ui/button";

import { formatBytes } from "./export-phase";

export function ExportSuccess({
  filename,
  fileSizeBytes,
  durationLabel,
  resolutionLabel,
  frameRate,
  format,
  canDownload,
  canShare,
  onPlay,
  onDownload,
  onShare,
  onExportAgain,
  onClose,
}: {
  filename: string;
  fileSizeBytes: number | null;
  durationLabel: string;
  resolutionLabel: string;
  frameRate: number;
  format: string;
  canDownload: boolean;
  canShare: boolean;
  onPlay: () => void;
  onDownload: () => void;
  onShare: () => void;
  onExportAgain: () => void;
  onClose: () => void;
}) {
  return (
    <div className="export-card space-y-4 p-4">
      <div className="flex items-start gap-2">
        <CheckCircle2 className="mt-0.5 h-5 w-5 text-[color:var(--export-success)]" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-[color:var(--export-success)]">
            Export Completed Successfully
          </p>
          <p className="mt-1 font-mono text-xs text-[color:var(--export-text)]">{filename}</p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-[10px] uppercase tracking-wide text-[color:var(--export-text-secondary)]">
            File size
          </dt>
          <dd className="mt-1 font-mono">{formatBytes(fileSizeBytes)}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide text-[color:var(--export-text-secondary)]">
            Duration
          </dt>
          <dd className="mt-1 font-mono">{durationLabel}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide text-[color:var(--export-text-secondary)]">
            Resolution
          </dt>
          <dd className="mt-1 font-mono">{resolutionLabel}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide text-[color:var(--export-text-secondary)]">
            Frame rate
          </dt>
          <dd className="mt-1 font-mono">{frameRate} FPS</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide text-[color:var(--export-text-secondary)]">
            Format
          </dt>
          <dd className="mt-1 font-mono uppercase">{format}</dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button type="button" variant="outline" onClick={onPlay} disabled={!canDownload}>
          <Play className="h-4 w-4" aria-hidden /> Play Video
        </Button>
        <Button type="button" onClick={onDownload} disabled={!canDownload}>
          <Download className="h-4 w-4" aria-hidden /> Download {filename}
        </Button>
        {canShare ? (
          <Button type="button" variant="outline" onClick={onShare}>
            <Share2 className="h-4 w-4" aria-hidden /> Share Video
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={onExportAgain}>
          <RotateCcw className="h-4 w-4" aria-hidden /> Export Again
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}
