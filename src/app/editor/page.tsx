import type { Metadata } from "next";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";

import { EditorRoute } from "@/components/editor/editor-route";

export const metadata: Metadata = { title: "Editor" };

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div className="editor-shell-height flex items-center justify-center gap-2 bg-background text-sm text-text-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Loading editor…
        </div>
      }
    >
      <EditorRoute />
    </Suspense>
  );
}
