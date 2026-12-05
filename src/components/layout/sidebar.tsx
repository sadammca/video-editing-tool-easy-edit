"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clapperboard,
  CircleHelp,
  FolderOpen,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
} from "lucide-react";

import { APP_CONFIG } from "@/config/app";
import { useProjectCreation } from "@/features/projects/project-creation-provider";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const NAV_ITEMS = [
  { href: APP_CONFIG.routes.dashboard, label: "Dashboard", icon: LayoutDashboard },
  { href: APP_CONFIG.routes.projects, label: "My Projects", icon: FolderOpen },
  { href: APP_CONFIG.routes.settings, label: "Settings", icon: Settings },
  { href: "/help", label: "Help & Support", icon: CircleHelp },
] as const;

export function Sidebar() {
  const pathname = usePathname();
  const { openCreateProject } = useProjectCreation();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        "flex shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200",
        collapsed ? "w-[var(--sidebar-width-collapsed)]" : "w-[var(--sidebar-width)]",
      )}
    >
      <div className="flex h-14 items-center gap-2 border-b border-border px-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Clapperboard className="h-4 w-4" aria-hidden />
        </div>
        {!collapsed ? (
          <span className="truncate text-sm font-semibold tracking-tight">{APP_CONFIG.name}</span>
        ) : null}
      </div>

      <div className="p-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={openCreateProject}
              aria-label="New project"
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-primary-foreground transition-colors",
                "bg-primary hover:bg-primary/90",
                collapsed && "justify-center px-0",
              )}
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              {!collapsed ? <span>New Project</span> : null}
            </button>
          </TooltipTrigger>
          {collapsed ? <TooltipContent side="right">New Project</TooltipContent> : null}
        </Tooltip>
      </div>

      <nav className="flex-1 space-y-1 px-2 py-1" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          const link = (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              aria-label={item.label}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-primary/10 text-primary"
                  : "text-text-secondary hover:bg-accent hover:text-foreground",
                collapsed && "justify-center px-0",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </Link>
          );
          return collapsed ? (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>

      <div className="border-t border-border p-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-3 py-2 text-xs text-text-muted transition-colors hover:bg-accent hover:text-foreground",
                collapsed && "justify-center px-0",
              )}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden />
              )}
              {!collapsed ? <span>Collapse</span> : null}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{collapsed ? "Expand" : "Collapse"}</TooltipContent>
        </Tooltip>
      </div>
    </aside>
  );
}
