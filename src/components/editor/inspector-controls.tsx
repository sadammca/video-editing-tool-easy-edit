"use client";

import { useId, useState } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseHexColor } from "@/lib/composition/color";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";

export function InspectorField({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        <span className="font-mono text-[11px] text-text-muted">
          {value}
          {suffix ?? ""}
        </span>
      </div>
      <Slider
        id={id}
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(next) => onChange(next[0] ?? value)}
        aria-label={label}
      />
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <InspectorField label={label} htmlFor={id}>
      <Select value={value} onValueChange={(next) => onChange(next as T)}>
        <SelectTrigger id={id} aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </InspectorField>
  );
}

/**
 * Colour picker with one-click swatches, a custom colour input and an optional
 * "none" state (`value === null`), e.g. a transparent shape fill.
 */
export function ColorField({
  label,
  value,
  swatches,
  allowNone = false,
  noneLabel = "None",
  fallbackColor = "#ffffff",
  onChange,
}: {
  label: string;
  value: string | null;
  swatches: readonly { value: string; label: string }[];
  allowNone?: boolean;
  noneLabel?: string;
  /** Shown in the custom picker while `value` is null. */
  fallbackColor?: string;
  onChange: (value: string | null) => void;
}) {
  const id = useId();
  const normalized = value?.toLowerCase() ?? null;
  // While typing, show exactly what was typed; otherwise mirror the current colour.
  const [draft, setDraft] = useState<string | null>(null);
  const shownCode = draft ?? (value ? value.toUpperCase() : "");
  const invalidDraft = draft !== null && draft.trim() !== "" && parseHexColor(draft) === null;
  return (
    <InspectorField label={label} htmlFor={id}>
      <div className="space-y-2" role="group" aria-label={label}>
        <div className="flex flex-wrap items-center gap-1.5">
          {allowNone ? (
            <button
              type="button"
              aria-label={`${label}: ${noneLabel}`}
              aria-pressed={value === null}
              title={noneLabel}
              onClick={() => onChange(null)}
              className={
                "relative h-6 w-6 overflow-hidden rounded-full border bg-surface-2 transition-shadow " +
                (value === null
                  ? "border-primary ring-2 ring-primary ring-offset-1 ring-offset-background"
                  : "border-border hover:border-primary")
              }
            >
              <span
                aria-hidden
                className="absolute left-1/2 top-1/2 h-px w-[140%] -translate-x-1/2 -translate-y-1/2 rotate-45 bg-destructive"
              />
            </button>
          ) : null}
          {swatches.map((swatch) => {
            const active = normalized === swatch.value.toLowerCase();
            return (
              <button
                key={swatch.value}
                type="button"
                aria-label={`${label}: ${swatch.label}`}
                aria-pressed={active}
                title={swatch.label}
                onClick={() => onChange(swatch.value)}
                className={
                  "h-6 w-6 rounded-full border transition-shadow " +
                  (active
                    ? "border-primary ring-2 ring-primary ring-offset-1 ring-offset-background"
                    : "border-border hover:border-primary")
                }
                style={{ backgroundColor: swatch.value }}
              />
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <input
            id={id}
            type="color"
            value={value ?? fallbackColor}
            onChange={(event) => onChange(event.target.value)}
            className="h-8 w-12 shrink-0 cursor-pointer rounded-md border border-input bg-surface-2"
            aria-label={`${label} custom`}
          />
          <Input
            value={shownCode}
            placeholder={noneLabel}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            aria-label={`${label} hex code`}
            aria-invalid={invalidDraft}
            onChange={(event) => {
              const text = event.target.value;
              setDraft(text);
              const parsed = parseHexColor(text);
              if (parsed) {
                onChange(parsed);
              }
            }}
            onFocus={(event) => event.target.select()}
            onBlur={() => setDraft(null)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
            }}
            className={
              "h-8 font-mono text-xs uppercase " +
              (invalidDraft ? "border-destructive focus-visible:ring-destructive" : "")
            }
          />
        </div>
        <p className="text-[10px] text-text-muted">
          Type or paste a colour code, e.g. #E13737
        </p>
      </div>
    </InspectorField>
  );
}

export function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1.5">
      <Label asChild>
        <span>{label}</span>
      </Label>
      <div className="rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text-secondary">
        {value}
      </div>
    </div>
  );
}
