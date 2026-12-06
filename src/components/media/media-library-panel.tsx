"use client";
/* eslint-disable react-hooks/set-state-in-effect -- media selection and availability are
 * reconciled with the persisted project list after imports and hydration. */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckSquare,
  Eye,
  Files,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Music,
  Plus,
  Search,
  Trash2,
  Video,
  BadgeCheck,
} from "lucide-react";

import { MediaPreviewDialog } from "@/components/media/media-preview-dialog";
import { MediaThumbnail } from "@/components/media/media-thumbnail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProjects } from "@/features/projects/projects-provider";
import { useEditor } from "@/features/video-editor/editor-store";
import type { StudioProject } from "@/features/projects/types";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import { DEFAULT_BACKGROUND, resolveTargetTrack } from "@/lib/composition/defaults";
import { detachRemovedMedia } from "@/lib/composition/sanitize";
import {
  addAudioClip,
  addImageClip,
  addLogoClip,
  addVideoClip,
} from "@/lib/composition/timeline";
import { relinkMediaReference } from "@/lib/media/media-relink-service";
import { importProjectMediaFiles } from "@/lib/media/project-media-import";
import {
  MEDIA_ACCEPT_ATTRIBUTE,
  mediaAcceptAttributeFor,
  mediaKindFromExtension,
} from "@/lib/media/media-validation-service";
import { cn } from "@/lib/utils";
import {
  formatFileSize,
  formatMediaDuration,
} from "@/lib/utilities/format";
import { extensionOf } from "@/lib/utilities/path";
import type {
  MediaAvailability,
  MediaKind,
  MediaReference,
} from "@/types";

type MediaFilter = "all" | MediaKind;
type SortMode = "recent" | "name" | "size";

const FILTERS: { id: MediaFilter; label: string; icon: typeof Video }[] = [
  { id: "all", label: "All", icon: Files },
  { id: "video", label: "Videos", icon: Video },
  { id: "image", label: "Images", icon: ImageIcon },
  { id: "audio", label: "Audio", icon: Music },
];

/** Filter and sort media library items by category, search query and sort mode. */
export function filterMediaLibraryItems(
  items: readonly MediaReference[],
  options: { filter: MediaFilter; query: string; sort: SortMode },
): MediaReference[] {
  const normalized = options.query.trim().toLowerCase();
  const filtered = items.filter((item) => {
    const matchesFilter = options.filter === "all" || item.kind === options.filter;
    const matchesQuery = !normalized || item.name.toLowerCase().includes(normalized);
    return matchesFilter && matchesQuery;
  });
  return [...filtered].sort((a, b) => {
    if (options.sort === "name") return a.name.localeCompare(b.name);
    if (options.sort === "size") return b.sizeBytes - a.sizeBytes;
    return b.importedAt.localeCompare(a.importedAt);
  });
}

const AVAILABILITY_LABEL: Record<MediaAvailability, string> = {
  available: "Available",
  missing: "Missing",
  unverified: "Unverified",
};

export function MediaLibraryPanel({
  project,
  className,
}: {
  project: StudioProject | null;
  className?: string;
}) {
  const { service } = usePlatform();
  const { workspace } = useWorkspace();
  const { saveProject } = useProjects();
  const { state: editorState, updateComposition, dispatch } = useEditor();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const relinkInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<MediaFilter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("recent");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [relinkTarget, setRelinkTarget] = useState<string | null>(null);
  const [availability, setAvailability] = useState<Record<string, MediaAvailability>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = useMemo(() => project?.mediaItems ?? [], [project?.mediaItems]);
  const activeId = selectedIds[selectedIds.length - 1] ?? null;
  const active = items.find((item) => item.id === activeId) ?? null;
  const preview = items.find((item) => item.id === previewId) ?? null;

  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => items.some((item) => item.id === id)));
  }, [items]);

  useEffect(() => {
    if (!service || items.length === 0) {
      setAvailability({});
      return;
    }
    let activeEffect = true;
    void Promise.all(
      items.map(async (item) => [item.id, await service.media.checkAvailability(item)] as const),
    ).then((entries) => {
      if (activeEffect) {
        setAvailability(Object.fromEntries(entries));
      }
    });
    return () => {
      activeEffect = false;
    };
  }, [items, service]);

  const visible = useMemo(
    () => filterMediaLibraryItems(items, { filter, query, sort }),
    [items, filter, query, sort],
  );

  const countFor = (kind: MediaFilter) =>
    kind === "all" ? items.length : items.filter((item) => item.kind === kind).length;

  // Drop selection for items hidden by the active category/search filter.
  useEffect(() => {
    const visibleIds = new Set(visible.map((item) => item.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => visibleIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [visible]);

  const toggleSelection = (id: string, additive: boolean) => {
    setSelectedIds((prev) => {
      if (!additive) return [id];
      return prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const importAccept = mediaAcceptAttributeFor(filter);
  const importKindLabel: Record<MediaFilter, string> = {
    all: "media",
    video: "video",
    image: "image",
    audio: "audio",
  };

  const handleImport = async (files: File[]) => {
    if (!service || !workspace || !project) {
      setError("Create or open a saved project before importing media.");
      return;
    }
    if (files.length === 0) {
      return;
    }
    // Category tabs also scope the picker; still reject mismatched files if the
    // OS dialog lets the user choose "All files".
    const allowed =
      filter === "all"
        ? files
        : files.filter((file) => mediaKindFromExtension(extensionOf(file.name)) === filter);
    const rejected = filter === "all" ? [] : files.filter((file) => !allowed.includes(file));
    if (allowed.length === 0) {
      setError(
        `Select ${importKindLabel[filter]} files only. Other media types are blocked while this tab is active.`,
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setBusy("Preparing import…");
    setError(null);
    setNotice(null);
    try {
      const outcome = await importProjectMediaFiles({
        files: allowed,
        service,
        workspaceRoot: workspace.rootPath,
        project,
        composition: editorState.composition,
        saveProject,
        onProgress: setBusy,
      });
      const imported = outcome.imported.map((entry) => entry.reference);
      setAvailability((prev) => {
        const next = { ...prev };
        for (const reference of imported) next[reference.id] = "available";
        return next;
      });
      const warnings = outcome.imported.flatMap((entry) => entry.warnings);
      const parts = [
        imported.length ? `Imported ${imported.length} file${imported.length === 1 ? "" : "s"}.` : "",
        outcome.skipped.length ? `${outcome.skipped.length} duplicate skipped.` : "",
        outcome.failed.length ? `${outcome.failed.length} failed.` : "",
        rejected.length
          ? `${rejected.length} file${rejected.length === 1 ? "" : "s"} skipped (not ${importKindLabel[filter]}).`
          : "",
      ].filter(Boolean);
      setNotice(parts.join(" ") || "No files were imported.");
      if (outcome.failed.length > 0) {
        setError(outcome.failed.map((entry) => `${entry.sourceName}: ${entry.message}`).join(" "));
      } else if (warnings.length > 0) {
        setNotice(`${parts.join(" ")} ${warnings[0]}`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The import failed.");
    } finally {
      setBusy(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRelinkFile = async (file: File | undefined) => {
    const target = items.find((item) => item.id === relinkTarget);
    if (!file || !target || !service || !workspace || !project) {
      return;
    }
    const targetId = target.id;
    setBusy(`Relinking ${target.name}…`);
    setError(null);
    try {
      const [source] = await service.media.registerFiles([file]);
      if (!source) throw new Error("The replacement file could not be read.");
      const result = await relinkMediaReference(target, source, {
        mediaService: service.media,
        fileService: service.files,
        workspaceRoot: workspace.rootPath,
        projectId: project.id,
        otherMedia: project.mediaItems,
        onProgress: (progress) =>
          setBusy(`${progress.phase}: ${progress.sourceName} (${progress.percent}%)`),
      });
      const nextItems = project.mediaItems.map((item) =>
        item.id === targetId ? result.reference : item,
      );
      await saveProject({ ...project, composition: editorState.composition, mediaItems: nextItems });
      setAvailability((prev) => ({ ...prev, [targetId]: "available" }));
      setNotice(`Relinked ${target.name}. Timeline references were kept.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The media could not be relinked.");
    } finally {
      setRelinkTarget(null);
      setBusy(null);
      if (relinkInputRef.current) relinkInputRef.current.value = "";
    }
  };

  const handleRemove = async () => {
    if (!project || selectedIds.length === 0) return;
    const removeIds = new Set(selectedIds);
    setBusy("Removing media references…");
    setError(null);
    try {
      const remainingMedia = project.mediaItems.filter((item) => !removeIds.has(item.id));
      // Drop timeline clips (and background) that pointed at the removed media so
      // the timeline does not keep showing the deleted file name.
      const composition = detachRemovedMedia(
        editorState.composition,
        removeIds,
        remainingMedia,
      );
      updateComposition(() => composition);
      dispatch({ type: "CLEAR_CLIP_SELECTION" });
      await saveProject({
        ...project,
        composition,
        mediaItems: remainingMedia,
      });
      setSelectedIds([]);
      setNotice(
        "Removed the media reference and any timeline clips that used it. Workspace files are kept; use workspace settings to clean temporary data.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The reference could not be removed.");
    } finally {
      setBusy(null);
    }
  };

  const reveal = async (reference: MediaReference) => {
    if (!service) return;
    const revealed = await service.media.revealInFolder(reference);
    setNotice(
      revealed
        ? "Opened the containing folder."
        : "Revealing files is not available in this build.",
    );
  };

  const disabled = !project || !workspace || !service;

  const addToTimeline = (references: MediaReference[]) => {
    const composition = editorState.composition;
    if (references.length === 0) return;
    let next = composition;
    let lastClipId: string | null = null;
    let lastTrackId: string | null = null;
    const images = references.filter((item) => item.kind === "image");
    const videos = references.filter((item) => item.kind === "video");
    const audio = references.filter((item) => item.kind === "audio");
    const preferredTrackId = editorState.selectedTrackId;
    const videoTrack = resolveTargetTrack(next, "video", preferredTrackId);
    if (videoTrack && videos.length > 0) {
      for (const reference of videos) {
        const outcome = addVideoClip(next, {
          mediaId: reference.id,
          label: reference.name,
          trackId: videoTrack.id,
          sourceDurationMs: reference.metadata.durationMs,
        });
        next = outcome.composition;
        lastClipId = outcome.clip.id;
        lastTrackId = outcome.clip.trackId;
      }
    }
    const imageTrack = resolveTargetTrack(next, "image", preferredTrackId);
    if (imageTrack && images.length > 0) {
      for (const reference of images) {
        const outcome = addImageClip(next, {
          mediaId: reference.id,
          label: reference.name,
          trackId: imageTrack.id,
        });
        next = outcome.composition;
        lastClipId = outcome.clip.id;
        lastTrackId = outcome.clip.trackId;
      }
    }
    const audioTrack = resolveTargetTrack(next, "audio", preferredTrackId);
    if (audioTrack && audio.length > 0) {
      for (const reference of audio) {
        const outcome = addAudioClip(next, {
          mediaId: reference.id,
          label: reference.name,
          trackId: audioTrack.id,
          sourceDurationMs: reference.metadata.durationMs,
        });
        next = outcome.composition;
        lastClipId = outcome.clip.id;
        lastTrackId = outcome.clip.trackId;
      }
    }
    if (lastClipId && lastTrackId) {
      updateComposition(() => next);
      dispatch({ type: "SELECT_CLIP", trackId: lastTrackId, clipId: lastClipId });
      setNotice(
        images.length || videos.length || audio.length
          ? "Added selected media to the timeline."
          : "Select video, images or audio to add them to the timeline.",
      );
    }
  };

  const setAsBackground = (reference: MediaReference) => {
    updateComposition((current) => ({
      ...current,
      background: {
        ...current.background,
        type: reference.kind === "video" ? "video" : "image",
        mediaId: reference.id,
      },
    }));
    setNotice(`Set ${reference.name} as the project background.`);
  };

  const setAsLogo = (reference: MediaReference) => {
    const composition = editorState.composition;
    const track = composition.tracks.find((item) => item.kind === "logo");
    if (!track) {
      setError("This project has no logo track.");
      return;
    }
    const outcome = addLogoClip(composition, {
      mediaId: reference.id,
      label: reference.name,
      trackId: track.id,
    });
    updateComposition(() => outcome.composition);
    dispatch({ type: "SELECT_CLIP", trackId: outcome.clip.trackId, clipId: outcome.clip.id });
    setError(null);
    setNotice(`Added ${reference.name} as a logo. Adjust it in Logo & Branding.`);
  };

  const hasMediaBackground =
    editorState.composition.background.type !== "solid" &&
    editorState.composition.background.mediaId !== null;

  const removeBackground = () => {
    updateComposition((current) => ({
      ...current,
      background: { ...DEFAULT_BACKGROUND },
    }));
    setNotice("Removed project background.");
  };

  return (
    <section
      aria-label="Media library"
      className={
        className ??
        "hidden w-[var(--media-library-width)] shrink-0 flex-col border-r border-border bg-panel lg:flex"
      }
    >
      <div className="flex h-10 items-center justify-between gap-2 border-b border-border px-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          Media library
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || Boolean(busy)}
          title={
            disabled
              ? "Open a saved project to import media"
              : filter === "all"
                ? "Import local video, images or audio"
                : `Import ${importKindLabel[filter]} files only`
          }
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Import
        </Button>
        <input
          key={`import-${filter}`}
          ref={fileInputRef}
          type="file"
          accept={importAccept}
          multiple
          className="hidden"
          aria-label={`Import ${importKindLabel[filter]} files`}
          onChange={(event) => void handleImport(Array.from(event.target.files ?? []))}
        />
      </div>

      <div className="space-y-2 border-b border-border p-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search media"
            aria-label="Search media"
            className="h-8 pl-7 text-xs"
          />
        </div>
        <div className="flex items-center gap-1" role="tablist" aria-label="Media categories">
          {FILTERS.map((entry) => {
            const Icon = entry.icon;
            const count = countFor(entry.id);
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={filter === entry.id}
                aria-controls="media-library-items"
                onClick={() => setFilter(entry.id)}
                title={`${entry.label} (${count})`}
                className={cn(
                  "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded px-1 py-1 text-[10px] transition-colors",
                  filter === entry.id
                    ? "bg-primary/15 text-primary"
                    : "text-text-muted hover:bg-accent hover:text-foreground",
                )}
              >
                <span className="flex items-center gap-0.5">
                  <Icon className="h-3 w-3 shrink-0" aria-hidden />
                  <span className="truncate">{entry.label}</span>
                </span>
                <span className="tabular-nums text-[10px] opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex flex-1 items-center gap-1 text-[11px] text-text-muted">
            Sort
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortMode)}
              className="h-7 flex-1 rounded border border-input bg-surface-2 px-1 text-xs text-foreground"
              aria-label="Sort media"
            >
              <option value="recent">Newest</option>
              <option value="name">Name</option>
              <option value="size">Largest</option>
            </select>
          </label>
          <div className="flex items-center" role="group" aria-label="Media view">
            <Button
              variant={view === "grid" ? "secondary" : "ghost"}
              size="icon"
              className="h-7 w-7"
              aria-label="Grid view"
              aria-pressed={view === "grid"}
              onClick={() => setView("grid")}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden />
            </Button>
            <Button
              variant={view === "list" ? "secondary" : "ghost"}
              size="icon"
              className="h-7 w-7"
              aria-label="List view"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <List className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </div>
          {visible.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setSelectedIds(visible.map((item) => item.id))}
            >
              <CheckSquare className="h-3 w-3" aria-hidden />
              All
            </Button>
          ) : null}
        </div>
      </div>

      <div
        id="media-library-items"
        className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2"
      >
        {!project ? (
          <p className="rounded border border-border bg-surface-2 p-3 text-xs text-text-muted">
            Open a saved project to import media. The demo editor does not persist files.
          </p>
        ) : visible.length === 0 ? (
          <p className="rounded border border-dashed border-border p-4 text-center text-xs text-text-muted">
            {items.length === 0
              ? "No media yet. Import local video, images or audio."
              : "No media matches this filter."}
          </p>
        ) : (
          <div
            className={cn(
              view === "grid" ? "grid grid-cols-2 gap-2" : "flex flex-col gap-1",
            )}
            role="group"
            aria-label="Imported media"
          >
            {visible.map((item) => {
              const selected = selectedIds.includes(item.id);
              const status = availability[item.id] ?? item.availability;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={(event) => toggleSelection(item.id, event.metaKey || event.ctrlKey)}
                  onDoubleClick={() => setPreviewId(item.id)}
                  className={cn(
                    "group overflow-hidden rounded-md border bg-surface-1 text-left transition-colors",
                    view === "list" && "flex items-center gap-2 p-1",
                    selected
                      ? "border-primary ring-1 ring-primary/40"
                      : "border-border hover:border-primary/40",
                  )}
                  title={`${item.name} — ${AVAILABILITY_LABEL[status]}`}
                >
                  <span
                    className={cn(
                      "relative block overflow-hidden border-border",
                      view === "grid"
                        ? "aspect-video border-b"
                        : "h-10 w-14 shrink-0 rounded border",
                    )}
                  >
                    <MediaThumbnail
                      path={item.thumbnailPath}
                      kind={item.kind}
                      alt={`${item.name} thumbnail`}
                    />
                    {status === "missing" ? (
                      <span className="absolute left-1 top-1 rounded bg-destructive/90 px-1 py-0.5 text-[10px] font-medium text-destructive-foreground">
                        Missing
                      </span>
                    ) : null}
                    <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-0.5 text-[10px] text-white">
                      {formatMediaDuration(item.metadata.durationMs)}
                    </span>
                  </span>
                  <span className={view === "grid" ? "block space-y-0.5 p-1.5" : "min-w-0 flex-1 space-y-0.5"}>
                    <span className="block truncate text-[11px] font-medium" title={item.name}>
                      {item.name}
                    </span>
                    <span className="flex items-center justify-between text-[10px] text-text-muted">
                      <span className="uppercase">{item.extension}</span>
                      <span>{formatFileSize(item.sizeBytes)}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {busy ? (
        <p role="status" className="flex items-center gap-2 border-t border-border px-3 py-2 text-[11px] text-primary">
          <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden />
          <span className="truncate">{busy}</span>
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="border-t border-border px-3 py-2 text-[11px] text-text-muted">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="flex items-start gap-1 border-t border-border px-3 py-2 text-[11px] text-error">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}

      {hasMediaBackground && !active ? (
        <div
          className="flex flex-wrap items-center gap-1 border-t border-border p-2"
          aria-label="Background actions"
        >
          <span className="text-[11px] text-text-muted">Background media is set</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={removeBackground}
          >
            Remove background
          </Button>
        </div>
      ) : null}

      {active ? (
        <div className="flex flex-wrap items-center gap-1 border-t border-border p-2" aria-label="Selected media actions">
          <Badge
            variant={(availability[active.id] ?? active.availability) === "available" ? "success" : "warning"}
          >
            {AVAILABILITY_LABEL[availability[active.id] ?? active.availability]}
          </Badge>
          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setPreviewId(active.id)}>
            <Eye className="h-3 w-3" aria-hidden /> Preview
          </Button>
          {active.kind === "image" || active.kind === "video" || active.kind === "audio" ? (
            <Button
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => addToTimeline(selectedIds.length > 0 ? items.filter((item) => selectedIds.includes(item.id)) : [active])}
            >
              <Plus className="h-3 w-3" aria-hidden />
              Add to timeline
            </Button>
          ) : null}
          {active.kind === "image" || active.kind === "video" ? (
            <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setAsBackground(active)}>
              Set background
            </Button>
          ) : null}
          {hasMediaBackground ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[11px]"
              onClick={removeBackground}
            >
              Remove background
            </Button>
          ) : null}
          {active.kind === "image" ? (
            <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setAsLogo(active)}>
              <BadgeCheck className="h-3 w-3" aria-hidden /> Set as logo
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={() => {
              setRelinkTarget(active.id);
              relinkInputRef.current?.click();
            }}
          >
            <Link2 className="h-3 w-3" aria-hidden /> Relink
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={() => void reveal(active)}
            disabled={!service?.media.getCapabilities().revealInFolder}
            title="Reveal in folder is not available in the browser build"
          >
            <FolderOpen className="h-3 w-3" aria-hidden /> Reveal
          </Button>
          <Button
            size="icon"
            variant="destructive"
            className="h-7 w-7"
            aria-label={selectedIds.length > 1 ? `Remove (${selectedIds.length})` : "Remove"}
            title={selectedIds.length > 1 ? `Remove ${selectedIds.length} items` : "Remove"}
            onClick={() => void handleRemove()}
          >
            <Trash2 className="h-3 w-3" aria-hidden />
          </Button>
        </div>
      ) : null}

      <input
        ref={relinkInputRef}
        type="file"
        accept={MEDIA_ACCEPT_ATTRIBUTE}
        className="hidden"
        aria-label="Choose replacement media file"
        onChange={(event) => void handleRelinkFile(event.target.files?.[0])}
      />
      <MediaPreviewDialog
        reference={preview}
        open={Boolean(preview)}
        onOpenChange={(open) => {
          if (!open) setPreviewId(null);
        }}
      />
    </section>
  );
}
