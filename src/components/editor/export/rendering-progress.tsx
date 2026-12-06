"use client";

import { WaveformProgress } from "@/components/ui/waveform-progress";
import type { ExportProgress } from "@/types/export";

import {
  formatBytes,
  formatElapsed,
  renderingStatusMessage,
  type ExportUiPhase,
} from "./export-phase";

export function RenderingProgress({
  phase,
  progress,
  elapsedMs,
  processedBytes,
}: {
  phase: ExportUiPhase;
  progress: ExportProgress | null;
  elapsedMs: number;
  processedBytes?: number | null;
}) {
  const percent = progress?.completed ? 100 : (progress?.percent ?? null);
  const indeterminate = percent === null && !progress?.failed && !progress?.completed;
  const status = renderingStatusMessage(phase, progress?.stage);
  const speedLabel =
    elapsedMs > 1000 && percent !== null && percent > 1
      ? `${((percent / (elapsedMs / 1000)) * 1).toFixed(1)}%/s`
      : null;

  return (
    <div className="export-card space-y-3 p-4" role="status" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[color:var(--export-text)]">{status}</p>
          {progress?.message ? (
            <p className="mt-1 text-xs text-[color:var(--export-text-secondary)]">{progress.message}</p>
          ) : null}
        </div>
        <p className="shrink-0 font-mono text-sm text-[color:var(--export-primary)]">
          {indeterminate ? "Working…" : `${Math.round(percent ?? 0)}%`}
        </p>
      </div>

      <WaveformProgress percent={indeterminate ? null : percent} label={status} />

      <dl className="grid grid-cols-2 gap-2 text-[11px] text-[color:var(--export-text-secondary)] sm:grid-cols-4">
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Elapsed</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">{formatElapsed(elapsedMs)}</dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Remaining</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">
            {progress?.etaSeconds != null ? `~${progress.etaSeconds}s` : "Not available"}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Speed</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">
            {speedLabel ?? "Not available"}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wide opacity-70">Processed</dt>
          <dd className="mt-0.5 font-mono text-[color:var(--export-text)]">
            {formatBytes(processedBytes)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
