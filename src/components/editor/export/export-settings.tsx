"use client";

import { ChevronDown, FolderOpen } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { ExportSettings as ExportSettingsModel } from "@/types/composition";
import type { ExportFormat } from "@/types/export";

import { InspectorField, SelectField } from "../inspector-controls";
import {
  ASPECT_RATIO_OPTIONS,
  FRAME_RATE_OPTIONS,
  QUALITY_OPTIONS,
  RESOLUTION_OPTIONS,
} from "./export-presets";
import { formatBytes } from "./export-phase";

export function ExportSettingsPanel({
  settings,
  formatOptions,
  filenameBase,
  filenameExtension,
  effectiveLocation,
  estimatedBytes,
  outputSummary,
  disabled,
  canPickDestination,
  notifyWhenDone,
  onNotifyWhenDoneChange,
  onChange,
  onFilenameBaseChange,
  onChooseDestination,
}: {
  settings: ExportSettingsModel;
  formatOptions: readonly {
    value: ExportFormat;
    label: string;
    disabled?: boolean;
  }[];
  filenameBase: string;
  filenameExtension: string;
  effectiveLocation: string;
  estimatedBytes: number | null;
  outputSummary: string;
  disabled?: boolean;
  canPickDestination?: boolean;
  notifyWhenDone: boolean;
  onNotifyWhenDoneChange: (value: boolean) => void;
  onChange: (patch: Partial<ExportSettingsModel>) => void;
  onFilenameBaseChange: (value: string) => void;
  onChooseDestination?: () => void;
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const qualityOptions =
    settings.quality === "custom"
      ? [...QUALITY_OPTIONS, { value: "custom" as const, label: "Custom bitrate" }]
      : QUALITY_OPTIONS;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <fieldset disabled={disabled} className="contents">
        <SelectField
          label="Format"
          value={settings.format}
          options={formatOptions}
          onChange={(format) => onChange({ format })}
        />
        <SelectField
          label="Resolution"
          value={settings.resolution}
          options={RESOLUTION_OPTIONS}
          onChange={(resolution) => onChange({ resolution })}
        />
        <SelectField
          label="Aspect ratio"
          value={settings.aspectRatio}
          options={ASPECT_RATIO_OPTIONS}
          onChange={(aspectRatio) => onChange({ aspectRatio })}
        />
        <SelectField
          label="Frame rate"
          value={String(settings.frameRate)}
          options={FRAME_RATE_OPTIONS.map((option) => ({
            value: String(option.value),
            label: option.label,
          }))}
          onChange={(value) =>
            onChange({ frameRate: Number(value) as ExportSettingsModel["frameRate"] })
          }
        />
        <SelectField
          label="Quality"
          value={settings.quality}
          options={qualityOptions}
          onChange={(quality) =>
            onChange({
              quality,
              bitrateKbps: quality === "custom" ? (settings.bitrateKbps ?? 6000) : null,
            })
          }
        />
        <InspectorField label="Output filename">
          <div className="flex items-center gap-2">
            <Input
              value={filenameBase}
              disabled={disabled}
              onChange={(event) => onFilenameBaseChange(event.target.value)}
              aria-label="Output filename"
              className="font-mono text-xs"
            />
            <span className="shrink-0 text-xs text-[color:var(--export-text-secondary)]">
              .{filenameExtension}
            </span>
          </div>
        </InspectorField>
        </fieldset>
      </div>

      <div className="export-card space-y-2 p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium text-[color:var(--export-text-secondary)]">Output</p>
          {canPickDestination && onChooseDestination ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={onChooseDestination}
              disabled={disabled}
            >
              <FolderOpen className="h-3 w-3" aria-hidden /> Choose location
            </Button>
          ) : null}
        </div>
        <p className="truncate font-mono text-[10px] text-[color:var(--export-text-secondary)]" title={effectiveLocation}>
          Location: {effectiveLocation}
        </p>
        <p className="text-[11px] text-[color:var(--export-text-secondary)]">{outputSummary}</p>
        <p className="text-[11px] text-[color:var(--export-text-secondary)]">
          Estimated size: {formatBytes(estimatedBytes)}
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border border-[color:var(--export-border)] bg-[color:var(--export-card)] px-3 py-2.5">
        <div>
          <Label htmlFor="export-notify" className="text-xs text-[color:var(--export-text)]">
            Notify when done
          </Label>
          <p className="text-[10px] text-[color:var(--export-text-secondary)]">
            Uses browser notifications when permission is granted.
          </p>
        </div>
        <Switch
          id="export-notify"
          checked={notifyWhenDone}
          disabled={disabled}
          onCheckedChange={onNotifyWhenDoneChange}
          aria-label="Notify when done"
        />
      </div>

      <div className="rounded-lg border border-[color:var(--export-border)]">
        <button
          type="button"
          className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium text-[color:var(--export-text-secondary)]"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((open) => !open)}
        >
          Advanced settings
          <ChevronDown
            className={`h-4 w-4 transition-transform ${advancedOpen ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        {advancedOpen ? (
          <div className="grid gap-3 border-t border-[color:var(--export-border)] p-3 sm:grid-cols-2">
            <SelectField
              label="Quality mode"
              value={settings.quality}
              options={[
                ...QUALITY_OPTIONS,
                { value: "custom" as const, label: "Custom bitrate" },
              ]}
              onChange={(quality) => onChange({ quality })}
            />
            {settings.quality === "custom" ? (
              <InspectorField label="Custom bitrate (kbps)">
                <Input
                  type="number"
                  min={100}
                  disabled={disabled}
                  value={settings.bitrateKbps ?? 6000}
                  onChange={(event) => onChange({ bitrateKbps: Number(event.target.value) })}
                  aria-label="Custom export bitrate"
                />
              </InspectorField>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
