import type { Metadata } from "next";
import { CircleHelp, FolderLock, LifeBuoy, Rocket, Wrench } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Help & Support" };

const WORKFLOW = [
  "Create a project and choose an aspect ratio, resolution and frame rate.",
  "Import video, image and audio files from your local workspace.",
  "Arrange clips on the timeline and trim them to the sections you want.",
  "Add text, overlays, a watermark or branding as separate editor tools.",
  "Preview the composition, then export it. In the browser the file downloads; on desktop it is saved to your workspace.",
];

const SHORTCUTS = [
  { keys: "Cmd/Ctrl + S", action: "Save the project now" },
  { keys: "Cmd/Ctrl + Z", action: "Undo" },
  { keys: "Cmd/Ctrl + Shift + Z", action: "Redo" },
  { keys: "← / →", action: "Move playhead by 0.5 s (when the timeline ruler is focused)" },
  { keys: "Esc", action: "Close an open dialog" },
  { keys: "Tab", action: "Move focus between controls" },
];

const FAQ = [
  {
    question: "Where are my files stored?",
    answer:
      "Everything stays in the local workspace you selected. Video Studio never uploads media to a server.",
  },
  {
    question: "Can I use Video Studio in the browser?",
    answer:
      "Yes. The browser build stores projects and imported media in browser storage (or a folder you choose) and exports with ffmpeg.wasm in the tab. Nothing is uploaded. Clearing the site's data removes browser-stored projects.",
  },
  {
    question: "Why is export unavailable or slow?",
    answer:
      "In the browser, export needs WebAssembly and runs on one thread, so long or high-resolution projects take a while; keep the tab open. On desktop, export needs FFmpeg installed on this computer. Controls are disabled rather than faking output when a renderer is missing.",
  },
  {
    question: "Are my projects saved?",
    answer:
      "Yes. Projects autosave to your workspace as project.json, with backups and crash recovery. Use Cmd/Ctrl+S to save immediately.",
  },
];

const TROUBLESHOOTING = [
  "If the workspace is reported unavailable, choose another folder in Settings.",
  "If the editor looks cramped on a laptop, collapse the sidebar and inspector panels.",
  "If an export fails, read the message in the export dialog and check that the imported media is still available (Missing media dialog).",
];

export default function HelpPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Help & Support"
        description="Learn the basics of the local-first Video Studio workflow."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rocket className="h-4 w-4 text-primary" aria-hidden />
            Introduction
          </CardTitle>
          <CardDescription>One editor for every part of your video.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-text-secondary">
          <p>
            Video Studio is a local-first video editing workspace. Media library, trimming,
            watermark, branding, text, audio and effects all live inside a single editor — none of
            them are separate applications.
          </p>
          <p className="text-text-muted">
            Everything runs on your device: there are no accounts and nothing is uploaded. This is
            a pre-release (0.1.0); see the known limitations in the release documentation.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Basic editing workflow</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-2">
            {WORKFLOW.map((step, index) => (
              <li key={step} className="flex gap-3 text-sm text-text-secondary">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Keyboard shortcuts</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y divide-border">
            {SHORTCUTS.map((shortcut) => (
              <div
                key={shortcut.keys}
                className="flex items-center justify-between py-2 text-sm"
              >
                <dt className="text-text-secondary">{shortcut.action}</dt>
                <dd>
                  <Badge variant="outline" className="font-mono">
                    {shortcut.keys}
                  </Badge>
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CircleHelp className="h-4 w-4 text-primary" aria-hidden />
            Frequently asked questions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {FAQ.map((item) => (
            <div key={item.question} className="space-y-1">
              <p className="text-sm font-medium">{item.question}</p>
              <p className="text-sm text-text-secondary">{item.answer}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FolderLock className="h-4 w-4 text-primary" aria-hidden />
            Local file storage
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-text-secondary">
          <p>
            Your workspace contains dedicated folders for projects, imports (images, videos,
            audio), exports, temporary files and workspace settings. Nothing leaves your device, and
            there is no cloud storage or collaboration.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-primary" aria-hidden />
            Troubleshooting
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-text-secondary">
            {TROUBLESHOOTING.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-4 flex items-center gap-2 text-xs text-text-muted">
            <LifeBuoy className="h-3.5 w-3.5" aria-hidden />
            No online account support is required or provided.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
