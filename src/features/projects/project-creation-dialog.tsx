"use client";

import { useEffect, useId, useState } from "react";
import { FolderOpen, ImagePlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useWorkspace } from "@/hooks/use-workspace";
import {
  computeDimensions,
  validateProjectDraft,
} from "@/lib/utilities/project-validation";

import { loadAppPreferences } from "@/lib/preferences/app-preferences";

import {
  ASPECT_RATIO_OPTIONS,
  DEFAULT_PROJECT_DRAFT,
  FRAME_RATE_OPTIONS,
  RESOLUTION_OPTIONS,
} from "./options";
import { useProjects } from "./projects-provider";
import type { AspectRatioId, FrameRate, ProjectDraft, ResolutionId } from "./types";

function draftFromPreferences(): ProjectDraft {
  const prefs = loadAppPreferences();
  return {
    ...DEFAULT_PROJECT_DRAFT,
    resolution: prefs.defaultResolution,
    fps: prefs.defaultFrameRate,
  };
}

interface ProjectCreationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (draft: ProjectDraft) => Promise<void> | void;
}

function shortEdge(resolution: ResolutionId): number {
  return RESOLUTION_OPTIONS.find((item) => item.id === resolution)?.shortEdge ?? 1080;
}

export function ProjectCreationDialog({ open, onOpenChange, onCreate }: ProjectCreationDialogProps) {
  const nameId = useId();
  const { workspace, changeWorkspace } = useWorkspace();
  const { hasProjectWithName } = useProjects();
  const [draft, setDraft] = useState<ProjectDraft>(() => draftFromPreferences());
  const [errors, setErrors] = useState<Partial<Record<keyof ProjectDraft, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);

  const dimensions = computeDimensions(draft.aspectRatio, shortEdge(draft.resolution));
  const locationLabel = workspace ? `${workspace.rootPath}/Projects` : "Workspace/Projects";
  const nameCollision = draft.name.trim().length > 0 && hasProjectWithName(draft.name);

  useEffect(() => {
    return () => {
      if (thumbPreviewUrl) {
        URL.revokeObjectURL(thumbPreviewUrl);
      }
    };
  }, [thumbPreviewUrl]);

  const setThumbnailFile = (file: File | null) => {
    if (thumbPreviewUrl) {
      URL.revokeObjectURL(thumbPreviewUrl);
    }
    setThumbPreviewUrl(file ? URL.createObjectURL(file) : null);
    setDraft((prev) => ({ ...prev, thumbnailFile: file }));
  };

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setDraft(draftFromPreferences());
    } else {
      if (thumbPreviewUrl) {
        URL.revokeObjectURL(thumbPreviewUrl);
      }
      setThumbPreviewUrl(null);
      setDraft(draftFromPreferences());
      setErrors({});
      setSubmitError(null);
      setSubmitting(false);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateProjectDraft({ ...draft, location: locationLabel });
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }
    if (nameCollision) {
      setErrors({ name: `A project named "${draft.name.trim()}" already exists.` });
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onCreate({
        ...draft,
        name: draft.name.trim(),
        location: locationLabel,
      });
      setDraft(draftFromPreferences());
      setErrors({});
    } catch (cause) {
      setSubmitError(
        cause instanceof Error ? cause.message : "The project could not be saved.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent aria-describedby={`${nameId}-description`}>
        <DialogHeader>
          <DialogTitle>Create project</DialogTitle>
          <DialogDescription id={`${nameId}-description`}>
            Configure the canvas for your new video project. You can change these later.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor={nameId}>Project name</Label>
            <Input
              id={nameId}
              value={draft.name}
              autoFocus
              placeholder="My first video"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? `${nameId}-error` : undefined}
              onChange={(event) => {
                setDraft((prev) => ({ ...prev, name: event.target.value }));
                if (errors.name) {
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }
              }}
            />
            {errors.name ? (
              <p id={`${nameId}-error`} role="alert" className="text-xs text-error">
                {errors.name}
              </p>
            ) : nameCollision ? (
              <p className="text-xs text-warning">
                A project with this name already exists in the current workspace.
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Project location</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void changeWorkspace()}
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden />
                Change folder
              </Button>
            </div>
            <div className="truncate rounded-md border border-border bg-surface-2 px-3 py-2 font-mono text-xs text-text-secondary" title={locationLabel}>
              {locationLabel}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`${nameId}-aspect`}>Aspect ratio</Label>
              <Select
                value={draft.aspectRatio}
                onValueChange={(value) =>
                  setDraft((prev) => ({ ...prev, aspectRatio: value as AspectRatioId }))
                }
              >
                <SelectTrigger id={`${nameId}-aspect`} aria-label="Aspect ratio">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ASPECT_RATIO_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${nameId}-resolution`}>Resolution</Label>
              <Select
                value={draft.resolution}
                onValueChange={(value) =>
                  setDraft((prev) => ({ ...prev, resolution: value as ResolutionId }))
                }
              >
                <SelectTrigger id={`${nameId}-resolution`} aria-label="Resolution">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RESOLUTION_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor={`${nameId}-fps`}>Frame rate</Label>
              <Select
                value={String(draft.fps)}
                onValueChange={(value) =>
                  setDraft((prev) => ({ ...prev, fps: Number(value) as FrameRate }))
                }
              >
                <SelectTrigger id={`${nameId}-fps`} aria-label="Frame rate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FRAME_RATE_OPTIONS.map((fps) => (
                    <SelectItem key={fps} value={String(fps)}>
                      {fps} FPS
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Canvas output</Label>
              <div className="flex h-9 items-center rounded-md border border-border bg-surface-2 px-3 text-sm text-text-secondary">
                {dimensions.width} × {dimensions.height}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${nameId}-thumbnail`}>Optional project thumbnail</Label>
            <div className="flex items-center gap-3">
              <label
                htmlFor={`${nameId}-thumbnail`}
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs text-text-secondary hover:text-foreground"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden />
                {draft.thumbnailFile ? draft.thumbnailFile.name : "Choose thumbnail image"}
              </label>
              <input
                id={`${nameId}-thumbnail`}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setThumbnailFile(file);
                }}
              />
              {draft.thumbnailFile ? (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Clear custom thumbnail"
                  onClick={() => setThumbnailFile(null)}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </Button>
              ) : null}
              {thumbPreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- local user-selected preview blob
                <img
                  src={thumbPreviewUrl}
                  alt="Selected thumbnail preview"
                  className="h-9 w-16 rounded border border-border object-cover"
                />
              ) : null}
            </div>
          </div>

          {submitError ? (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive-foreground">
              {submitError}
            </p>
          ) : null}

          <p className="rounded-md border border-border bg-surface-2 p-3 text-xs text-text-muted">
            The project is saved to the active local workspace. No account or cloud storage is used.
          </p>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : "Create project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
