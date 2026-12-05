"use client";

import { useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  ArchiveRestore,
  Copy,
  FileText,
  History,
  Pencil,
  ShieldAlert,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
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
import type { RecoveryInspection } from "@/lib/projects";
import { formatFileSize, formatProjectDate, formatTimecode } from "@/lib/utilities/format";
import { validateProjectDraft } from "@/lib/utilities/project-validation";
import type { ProjectBackupEntry } from "@/types";

import { useProjects } from "./projects-provider";
import type { StudioProject } from "./types";

export function RenameProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: StudioProject | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!project || !open) return null;
  return (
    <RenameProjectDialogInner
      key={project.id}
      project={project}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}

function RenameProjectDialogInner({
  project,
  open,
  onOpenChange,
}: {
  project: StudioProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const inputId = useId();
  const { renameProject, hasProjectWithName } = useProjects();
  const [name, setName] = useState(project.name);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const duplicateWarning =
    name.trim() &&
    name.trim().toLowerCase() !== project.name.trim().toLowerCase() &&
    hasProjectWithName(name, project.id);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateProjectDraft({
      name,
      aspectRatio: project.aspectRatio,
      resolution: project.resolution,
      fps: project.fps,
    });
    if (!check.valid) {
      setError(check.errors.name ?? "Invalid project name.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await renameProject(project.id, name.trim());
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not rename project.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-primary" aria-hidden />
            Rename project
          </DialogTitle>
          <DialogDescription>
            Updates metadata and composition name while keeping the stable project ID and media references.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={inputId}>New project name</Label>
            <Input
              id={inputId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
            {duplicateWarning ? (
              <p className="text-xs text-warning">
                Another project in this workspace already uses this name.
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="text-xs text-error">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Renaming…" : "Rename"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DuplicateProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: StudioProject | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!project || !open) return null;
  return (
    <DuplicateProjectDialogInner
      key={project.id}
      project={project}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}

function DuplicateProjectDialogInner({
  project,
  open,
  onOpenChange,
}: {
  project: StudioProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const inputId = useId();
  const { duplicateProject } = useProjects();
  const [name, setName] = useState(`${project.name} (Copy)`);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateProjectDraft({
      name,
      aspectRatio: project.aspectRatio,
      resolution: project.resolution,
      fps: project.fps,
    });
    if (!check.valid) {
      setError(check.errors.name ?? "Invalid project name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await duplicateProject(project.id, name.trim());
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not duplicate project.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-4 w-4 text-primary" aria-hidden />
            Duplicate project
          </DialogTitle>
          <DialogDescription>
            Creates a separate local project copy with a new ID while keeping existing source media references intact without duplicating large media files.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={inputId}>Copy name</Label>
            <Input
              id={inputId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
            {error ? (
              <p role="alert" className="text-xs text-error">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Duplicating…" : "Duplicate project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: StudioProject | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { removeProject } = useProjects();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!project) return null;

  const confirmDelete = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeProject(project.id);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to delete project.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-error">
            <Trash2 className="h-4 w-4" aria-hidden />
            Delete “{project.name}”?
          </DialogTitle>
          <DialogDescription>
            This permanently deletes only the project folder ({project.location ?? `Projects/${project.id}`}), including its timeline state, backups, and recovery snapshots.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-md border border-border bg-surface-2 p-3 text-xs text-text-secondary">
          Your original imported media files and exported video files outside this project folder are never deleted.
        </div>
        {error ? (
          <p role="alert" className="text-xs text-error">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void confirmDelete()}
            disabled={busy}
          >
            {busy ? "Deleting…" : "Delete project"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BackupManagerDialog({
  project,
  open,
  onOpenChange,
  onRestored,
}: {
  project: StudioProject | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestored?: (restored: StudioProject) => void;
}) {
  if (!project || !open) return null;
  return (
    <BackupManagerDialogInner
      key={project.id}
      project={project}
      open={open}
      onOpenChange={onOpenChange}
      onRestored={onRestored}
    />
  );
}

function BackupManagerDialogInner({
  project,
  open,
  onOpenChange,
  onRestored,
}: {
  project: StudioProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestored?: (restored: StudioProject) => void;
}) {
  const { listBackups, createBackup, restoreBackup } = useProjects();
  const [backups, setBackups] = useState<ProjectBackupEntry[]>([]);
  const [description, setDescription] = useState("");
  const [loadedProjectId, setLoadedProjectId] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loading = loadedProjectId !== project.id;

  useEffect(() => {
    let active = true;
    void listBackups(project.id)
      .then((items) => {
        if (active) {
          setBackups(items);
          setLoadedProjectId(project.id);
        }
      })
      .catch((cause) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load backups.");
          setLoadedProjectId(project.id);
        }
      });
    return () => {
      active = false;
    };
  }, [listBackups, project]);

  const handleCreate = async () => {
    setError(null);
    setMessage(null);
    try {
      const outcome = await createBackup(
        project.id,
        description.trim() || "Manual checkpoint",
        "manual",
        true,
      );
      setDescription("");
      setBackups(await listBackups(project.id));
      setMessage(
        outcome.created
          ? `Backup created (${formatFileSize(outcome.entry.sizeBytes)}).`
          : "Backup matches latest checkpoint.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to create backup.");
    }
  };

  const handleRestore = async (backupId: string) => {
    setError(null);
    setMessage(null);
    try {
      const restored = await restoreBackup(project.id, backupId);
      setConfirmRestoreId(null);
      setBackups(await listBackups(project.id));
      setMessage("Backup restored safely. A pre-restore snapshot of your previous state was saved.");
      onRestored?.(restored);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Backup restoration failed.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" aria-hidden />
            Backups · {project.name}
          </DialogTitle>
          <DialogDescription>
            Local checkpoints stored inside {project.location ?? `Projects/${project.id}`}/backups. Restoring validates the backup and saves a snapshot of your current project first.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Backup description (e.g. Before trim pass)"
            aria-label="Backup description"
          />
          <Button type="button" onClick={() => void handleCreate()}>
            Create backup
          </Button>
        </div>

        {message ? <p className="text-xs text-success">{message}</p> : null}
        {error ? (
          <p role="alert" className="text-xs text-error">
            {error}
          </p>
        ) : null}

        <div className="max-h-72 space-y-2 overflow-y-auto">
          {loading ? (
            <p className="text-xs text-text-muted">Loading backups…</p>
          ) : backups.length === 0 ? (
            <p className="rounded-md border border-border bg-surface-2 p-3 text-xs text-text-muted">
              No local backups recorded yet for this project.
            </p>
          ) : (
            backups.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-2 p-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-foreground">
                      {entry.description}
                    </span>
                    <Badge variant="outline">v{entry.schemaVersion}</Badge>
                    <Badge variant="secondary">{entry.reason}</Badge>
                  </div>
                  <p className="text-text-muted">
                    {formatProjectDate(entry.createdAt)} · {formatFileSize(entry.sizeBytes)}
                  </p>
                </div>
                {confirmRestoreId === entry.id ? (
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleRestore(entry.id)}
                    >
                      Confirm restore
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmRestoreId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConfirmRestoreId(entry.id)}
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" aria-hidden />
                    Restore
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RecoveryDialog({
  inspection,
  open,
  onOpenChange,
  onRestored,
  onDismissed,
}: {
  inspection: RecoveryInspection | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestored?: (restored: StudioProject) => void;
  onDismissed?: () => void;
}) {
  const { restoreRecovery, dismissRecovery } = useProjects();
  const [inspectOpen, setInspectOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!inspection || !inspection.available) return null;

  const projectId = inspection.snapshot?.projectId;

  const handleRestore = async () => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    try {
      const restored = await restoreRecovery(projectId);
      onRestored?.(restored);
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to restore snapshot.");
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async () => {
    if (!projectId) {
      onOpenChange(false);
      return;
    }
    setBusy(true);
    try {
      await dismissRecovery(projectId);
      onDismissed?.();
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-warning">
            <ShieldAlert className="h-4 w-4" aria-hidden />
            Crash recovery snapshot detected
          </DialogTitle>
          <DialogDescription>
            {inspection.valid
              ? "An unsaved local recovery snapshot exists from an earlier session. Your saved project has not been overwritten."
              : "A recovery file was found, but failed validation and cannot be restored safely."}
          </DialogDescription>
        </DialogHeader>

        {inspection.valid && inspection.snapshot ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-surface-2 p-3">
              <div>
                <p className="text-text-muted">Last valid save</p>
                <p className="font-medium text-foreground">
                  {inspection.summaryDiff.savedUpdatedAt
                    ? formatProjectDate(inspection.summaryDiff.savedUpdatedAt)
                    : "None"}
                </p>
              </div>
              <div>
                <p className="text-text-muted">Recovery snapshot</p>
                <p className="font-medium text-foreground">
                  {inspection.summaryDiff.recoverySavedAt
                    ? formatProjectDate(inspection.summaryDiff.recoverySavedAt)
                    : "Unknown"}
                </p>
              </div>
              <div>
                <p className="text-text-muted">Clips in snapshot</p>
                <p className="font-medium text-foreground">
                  {inspection.summaryDiff.recoveryClipCount}
                </p>
              </div>
              <div>
                <p className="text-text-muted">Timeline duration</p>
                <p className="font-medium text-foreground">
                  {formatTimecode(inspection.summaryDiff.recoveryDurationMs)}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setInspectOpen((prev) => !prev)}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden />
              {inspectOpen ? "Hide snapshot details" : "Inspect snapshot"}
            </Button>

            {inspectOpen ? (
              <pre className="max-h-40 overflow-auto rounded-md border border-border bg-background p-2 font-mono text-[11px] text-text-secondary">
                {JSON.stringify(
                  {
                    projectId: inspection.snapshot.projectId,
                    name: inspection.snapshot.config.name,
                    schemaVersion: inspection.snapshot.schemaVersion,
                    checksum: inspection.snapshot.checksum,
                    tracks: inspection.snapshot.config.composition?.tracks.map((t) => ({
                      id: t.id,
                      clips: t.clips.length,
                    })),
                  },
                  null,
                  2,
                )}
              </pre>
            ) : null}
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-md border border-error/40 bg-error/10 p-3 text-xs text-error">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{inspection.error ?? "Snapshot validation failed."}</span>
          </div>
        )}

        {error ? (
          <p role="alert" className="text-xs text-error">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleDismiss()}
            disabled={busy}
          >
            Ignore &amp; discard
          </Button>
          {inspection.valid && inspection.snapshot ? (
            <Button type="button" onClick={() => void handleRestore()} disabled={busy}>
              {busy ? "Restoring…" : "Restore unsaved work"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
