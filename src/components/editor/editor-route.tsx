"use client";

import { useSearchParams } from "next/navigation";

import { EditorShell } from "./editor-shell";

/**
 * Resolves the project id from the query string so the editor route stays
 * compatible with static export (no dynamic route segments).
 */
export function EditorRoute() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get("project") ?? "demo";
  return <EditorShell projectId={projectId} />;
}
