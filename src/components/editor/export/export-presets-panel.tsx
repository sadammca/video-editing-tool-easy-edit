"use client";

import { cn } from "@/lib/utils";

import { EXPORT_PRESETS, type ExportPresetId } from "./export-presets";

export function ExportPresetsPanel({
  activeId,
  disabled,
  onSelect,
}: {
  activeId: ExportPresetId | null;
  disabled?: boolean;
  onSelect: (id: ExportPresetId) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-[color:var(--export-text-secondary)]">Export presets</p>
      <div className="flex flex-wrap gap-2">
        {EXPORT_PRESETS.map((preset) => {
          const active = activeId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(preset.id)}
              className={cn(
                "rounded-lg border px-3 py-2 text-left transition-colors",
                "disabled:pointer-events-none disabled:opacity-50",
                active
                  ? "border-[color:var(--export-primary)] bg-[color:color-mix(in_srgb,var(--export-primary)_18%,transparent)] text-[color:var(--export-text)] export-glow-ring"
                  : "border-[color:var(--export-border)] bg-[color:var(--export-card)] text-[color:var(--export-text-secondary)] hover:border-[color:var(--export-primary)] hover:text-[color:var(--export-text)]",
              )}
              aria-pressed={active}
            >
              <span className="block text-xs font-medium">{preset.label}</span>
              <span className="mt-0.5 block text-[10px] opacity-80">{preset.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
