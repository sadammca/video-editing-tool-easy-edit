"use client";

import { useEffect, useState } from "react";
import { Check, FolderCog, Info, Monitor, Moon, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { APP_CONFIG } from "@/config/app";
import { getPublicEnv } from "@/config/env";
import { FRAME_RATE_OPTIONS, RESOLUTION_OPTIONS } from "@/features/projects/options";
import type { FrameRate, ResolutionId } from "@/features/projects/types";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import { cleanupTrackedTempFiles } from "@/lib/media/temp-file-service";
import {
  applyReduceMotion,
  loadAppPreferences,
  saveAppPreferences,
  type AppPreferences,
} from "@/lib/preferences/app-preferences";
import { buildWorkspaceLayout } from "@/lib/workspace/workspace-layout";
import type { AppInfo } from "@/types";

function CapabilityRow({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <li className="flex items-center justify-between border-b border-border/60 py-2 text-sm last:border-0">
      <span className="text-text-secondary">{label}</span>
      {enabled ? (
        <span className="flex items-center gap-1 text-success">
          <Check className="h-3.5 w-3.5" aria-hidden /> Available
        </span>
      ) : (
        <span className="text-text-muted">Unavailable</span>
      )}
    </li>
  );
}

export function SettingsOverview() {
  const { service } = usePlatform();
  const { workspace, status, changeWorkspace } = useWorkspace();
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadAppPreferences());
  const [cleaning, setCleaning] = useState(false);
  const [cleanupMessage, setCleanupMessage] = useState<string | null>(null);
  const env = getPublicEnv();

  useEffect(() => {
    let active = true;
    if (!service) {
      return;
    }
    void service
      .getAppInfo()
      .then((info) => {
        if (active) setAppInfo(info);
      })
      .catch(() => {
        if (active) setAppInfo(null);
      });
    return () => {
      active = false;
    };
  }, [service]);

  const updatePrefs = (patch: Partial<AppPreferences>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      saveAppPreferences(next);
      if (patch.reduceMotion !== undefined) {
        applyReduceMotion(next.reduceMotion);
      }
      return next;
    });
  };

  if (!service) {
    return null;
  }

  const capabilities = service.capabilities;
  const temporaryPath = workspace ? buildWorkspaceLayout(workspace.rootPath).temporary : "Workspace/Temporary";

  const handleCleanup = async () => {
    if (!workspace || !service) return;
    setCleaning(true);
    setCleanupMessage(null);
    try {
      const result = await cleanupTrackedTempFiles(
        service.files,
        buildWorkspaceLayout(workspace.rootPath),
      );
      setCleanupMessage(
        result.failed.length > 0
          ? `Removed ${result.removed.length} tracked temporary file(s); ${result.failed.length} could not be removed.`
          : `Removed ${result.removed.length} tracked temporary file(s).`,
      );
    } catch (cause) {
      setCleanupMessage(
        cause instanceof Error ? cause.message : "Temporary cleanup failed.",
      );
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Settings"
        description="Local application preferences. No account or cloud settings exist."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FolderCog className="h-4 w-4 text-primary" aria-hidden />
            Workspace location
          </CardTitle>
          <CardDescription>All projects and media stay inside this local folder.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-md border border-border bg-surface-2 p-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              {workspace?.name ?? "No workspace"}
              {workspace?.preview ? (
                <Badge variant="secondary">
                  {workspace.mode === "browser-fsa" ? "Browser folder" : "Browser storage"}
                </Badge>
              ) : null}
            </p>
            <p className="mt-1 break-all font-mono text-xs text-text-muted">
              {workspace?.rootPath ?? "Select a workspace to continue."}
            </p>
          </div>
          {workspace?.preview ? (
            <p className="text-xs text-text-muted">
              This browser workspace is persisted in managed browser storage or a folder you
              selected. It is not presented as native desktop access. Projects and media stay local.
            </p>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void changeWorkspace()}
            disabled={!capabilities.nativeDirectoryPicker || status === "selecting"}
          >
            Change workspace
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-primary" aria-hidden />
            Application appearance
          </CardTitle>
          <CardDescription>Easy Editing uses a dark, desktop-first interface.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Theme</p>
              <p className="text-xs text-text-muted">Dark (default)</p>
            </div>
            <Badge variant="secondary">
              <Moon className="mr-1 h-3 w-3" aria-hidden /> Dark
            </Badge>
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Reduce motion</p>
              <p className="text-xs text-text-muted">Minimize interface animations. Saved in this browser.</p>
            </div>
            <Switch
              checked={prefs.reduceMotion}
              onCheckedChange={(checked) => updatePrefs({ reduceMotion: checked })}
              aria-label="Reduce motion"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Project defaults</CardTitle>
          <CardDescription>
            Applied when you open New project. Saved in this browser&apos;s local storage.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">
              Default resolution
            </span>
            <Select
              value={prefs.defaultResolution}
              onValueChange={(value) =>
                updatePrefs({ defaultResolution: value as ResolutionId })
              }
            >
              <SelectTrigger aria-label="Default resolution">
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
          <div className="space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">
              Default frame rate
            </span>
            <Select
              value={String(prefs.defaultFrameRate)}
              onValueChange={(value) =>
                updatePrefs({ defaultFrameRate: Number(value) as FrameRate })
              }
            >
              <SelectTrigger aria-label="Default frame rate">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-primary" aria-hidden />
            Temporary files
          </CardTitle>
          <CardDescription>Scratch space used during preview and export.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="break-all rounded-md border border-border bg-surface-2 p-3 font-mono text-xs text-text-muted">
            {temporaryPath}
          </p>
          <p className="text-xs text-text-muted">
            Cleanup only removes files recorded in the temporary manifest. Original imported media
            and project files are never deleted here.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleCleanup()}
            disabled={!workspace || cleaning}
          >
            {cleaning ? "Cleaning…" : "Clean temporary files"}
          </Button>
          {cleanupMessage ? (
            <p role="status" className="text-xs text-text-muted">
              {cleanupMessage}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" aria-hidden />
            Application information
          </CardTitle>
          <CardDescription>{appInfo?.name ?? "Easy Editing"}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant={service.info.isDesktop ? "success" : "secondary"}>
              {service.info.isDesktop ? "Desktop (Tauri)" : "Browser (Web)"}
            </Badge>
            <Badge variant="outline">Build: {env.buildTarget}</Badge>
            <Badge variant="outline">Channel: {env.appEnv}</Badge>
            {appInfo ? <Badge variant="outline">v{appInfo.version}</Badge> : null}
            {appInfo?.tauriVersion ? (
              <Badge variant="outline">Tauri {appInfo.tauriVersion}</Badge>
            ) : null}
          </div>
          <ul>
            <CapabilityRow label="Native filesystem" enabled={capabilities.nativeFileSystem} />
            <CapabilityRow
              label="Native directory picker"
              enabled={capabilities.nativeDirectoryPicker}
            />
            <CapabilityRow label="Persistent workspace" enabled={capabilities.persistentWorkspace} />
            <CapabilityRow label="Native FFmpeg processing" enabled={capabilities.ffmpeg} />
          </ul>
          <div className="flex items-center gap-2 rounded-md border border-border bg-surface-2 p-3 text-xs text-text-muted">
            <Monitor className="h-4 w-4" aria-hidden />
            {service.info.isDesktop
              ? "Export renders locally with the FFmpeg executable found on this computer. It is unavailable if FFmpeg is not installed."
              : "Export renders in this browser tab with ffmpeg.wasm and is offered as a download. Keep the tab open while rendering."}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>About Easy Editing</CardTitle>
          <CardDescription>Local-first video editor. Nothing is uploaded.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-text-secondary">
          <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5">
            <dt className="text-text-muted">Application</dt>
            <dd>{appInfo?.name ?? APP_CONFIG.name}</dd>
            <dt className="text-text-muted">Version</dt>
            <dd>{appInfo?.version ?? APP_CONFIG.version} (pre-release)</dd>
            <dt className="text-text-muted">Build</dt>
            <dd>
              {env.buildTarget} · {env.appEnv}
            </dd>
            <dt className="text-text-muted">Copyright</dt>
            <dd>
              [COPYRIGHT_HOLDER] (placeholder). Source/eval distribution only until the owner
              replaces this in LICENSE. See docs/release/licence-decision.md.
            </dd>
            <dt className="text-text-muted">Licence</dt>
            <dd>
              Proprietary (all rights reserved) strategy for the application; browser evaluation
              build also distributes GPL ffmpeg.wasm — see THIRD_PARTY_NOTICES.md. Desktop FFmpeg
              is not bundled; install a PATH binary that meets the documented minimum version.
            </dd>
          </dl>
          <div>
            <p className="font-medium text-text-secondary">Third-party components</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-text-muted">
              <li>ffmpeg.wasm core (FFmpeg, GPL-2.0-or-later) — browser renderer only</li>
              <li>@ffmpeg/ffmpeg and @ffmpeg/util (MIT) — browser renderer only</li>
              <li>Inter font (SIL Open Font License 1.1) — browser renderer text</li>
              <li>FFmpeg executable — desktop renderer, supplied by you (not bundled)</li>
            </ul>
            <p className="mt-1 text-text-muted">
              Full notices: THIRD_PARTY_NOTICES.md and docs/release/third-party-licenses.md.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
