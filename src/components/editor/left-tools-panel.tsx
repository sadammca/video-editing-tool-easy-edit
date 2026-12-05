"use client";

import { useEditor } from "@/features/video-editor/editor-store";
import { EDITOR_TOOLS } from "@/features/video-editor/tools";
import { cn } from "@/lib/utils";

export function LeftToolsPanel() {
  const { state, dispatch } = useEditor();

  return (
    <nav
      aria-label="Editor tools"
      className="flex w-48 shrink-0 flex-col border-r border-border bg-sidebar xl:w-56"
    >
      <div className="flex h-10 items-center border-b border-border px-3 text-xs font-semibold uppercase tracking-wide text-text-muted">
        Tools
      </div>
      <div className="scrollbar-thin flex-1 space-y-1 overflow-y-auto p-2" role="toolbar" aria-orientation="vertical">
        {EDITOR_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = state.tool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => dispatch({ type: "SELECT_TOOL", tool: tool.id })}
              aria-pressed={active}
              title={tool.description}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-text-secondary hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate text-[13px] font-medium">{tool.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
