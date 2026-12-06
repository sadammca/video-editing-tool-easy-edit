"use client";

import { useEditor } from "@/features/video-editor/editor-store";
import { EDITOR_TOOLS } from "@/features/video-editor/tools";
import { cn } from "@/lib/utils";
import type { EditorToolId } from "@/types/editor";

export function LeftToolsPanel({
  orientation = "vertical",
  onToolSelected,
}: {
  orientation?: "vertical" | "horizontal";
  onToolSelected?: (toolId: EditorToolId) => void;
}) {
  const { state, dispatch } = useEditor();
  const horizontal = orientation === "horizontal";

  return (
    <nav
      aria-label="Editor tools"
      className={cn(
        "shrink-0 border-border bg-sidebar",
        horizontal
          ? "safe-pb flex w-full border-t lg:hidden"
          : "hidden w-[var(--tools-rail-width)] flex-col border-r lg:flex",
      )}
    >
      {!horizontal ? (
        <div className="flex h-10 items-center border-b border-border px-3 text-xs font-semibold uppercase tracking-wide text-text-muted">
          Tools
        </div>
      ) : null}
      <div
        className={cn(
          horizontal
            ? "scrollbar-thin flex snap-x snap-mandatory items-stretch gap-1 overflow-x-auto overscroll-x-contain px-2 py-1.5 [-webkit-overflow-scrolling:touch]"
            : "scrollbar-thin flex-1 space-y-1 overflow-y-auto p-2",
        )}
        role="toolbar"
        aria-orientation={horizontal ? "horizontal" : "vertical"}
        data-editor-tools-scroll={horizontal ? "horizontal" : undefined}
      >
        {EDITOR_TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = state.tool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => {
                dispatch({ type: "SELECT_TOOL", tool: tool.id });
                onToolSelected?.(tool.id);
              }}
              aria-pressed={active}
              title={tool.description}
              className={cn(
                "touch-target transition-colors",
                horizontal
                  ? "flex min-h-12 w-[4.5rem] shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-[10px] font-medium"
                  : "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-text-secondary hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span
                className={cn(
                  horizontal
                    ? "max-w-full truncate text-center leading-tight"
                    : "truncate text-[13px] font-medium",
                )}
              >
                {horizontal ? tool.label.split(" ")[0] : tool.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
