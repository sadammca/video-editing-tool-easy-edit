"use client";

import { Button } from "@/components/ui/button";
import { WaveformProgress } from "@/components/ui/waveform-progress";

import { formatBytes } from "./export-phase";

export function DownloadProgress({
  filename,
  percent,
  downloadedBytes,
  totalBytes,
  speedBytesPerSec,
  etaSeconds,
  status,
  onCancel,
  onRetry,
  canCancel,
  failed,
}: {
  filename: string;
  percent: number | null;
  downloadedBytes: number | null;
  totalBytes: number | null;
  speedBytesPerSec: number | null;
  etaSeconds: number | null;
  status: string;
  onCancel?: () => void;
  onRetry?: () => void;
  canCancel?: boolean;
  failed?: boolean;
}) {
  return (
    <div className="export-card space-y-3 p-4" role="status" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[color:var(--export-text)]">{status}</p>
          <p className="mt-1 truncate font-mono text-xs text-[color:var(--export-text-secondary)]">
            {filename}
          </p>
        </div>
        <p className="shrink-0 font-mono text-sm text-[color:var(--export-primary)]">
          {percent === null ? "Working…" : `${Math.round(percent)}%`}
        </p>
      </div>

      {!failed ? <WaveformProgress percent={percent} label={status} /> : null}

      <dl className="grid grid-cols-2 gap-2 text-[11px] text-[color:var(--export-text-secondary)] sm:grid-cols-4">
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Downloaded</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">
            {formatBytes(downloadedBytes)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Total</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">
            {formatBytes(totalBytes)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Speed</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">
            {speedBytesPerSec != null ? `${formatBytes(speedBytesPerSec)}/s` : "Not available"}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Remaining</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">
            {etaSeconds != null ? `~${etaSeconds}s` : "Not available"}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-2">
        {failed && onRetry ? (
          <Button type="button" size="sm" onClick={onRetry}>
            Retry download
          </Button>
        ) : null}
        {canCancel && onCancel ? (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            Cancel download
          </Button>
        ) : null}
      </div>
    </div>
  );
}
