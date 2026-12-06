"use client";

import { useEffect, useId, useState } from "react";
import { Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useIsDesktopEditor } from "@/hooks/use-media-query";

import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

interface AppShellProps {
  title: string;
  children: React.ReactNode;
}

/** Standard application chrome: sidebar + top bar + scrollable content. */
export function AppShell({ title, children }: AppShellProps) {
  const isDesktop = useIsDesktopEditor();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const navOpen = isDesktop ? false : mobileNavOpen;
  const navId = useId();

  useEffect(() => {
    if (!navOpen) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [navOpen]);

  return (
    <div className="editor-shell-height flex overflow-hidden bg-background">
      <div className="hidden md:flex">
        <Sidebar />
      </div>

      {navOpen ? (
        <div className="fixed inset-0 z-[var(--z-overlay)] flex md:hidden" role="presentation">
          <button
            type="button"
            className="absolute inset-0 bg-black/60"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
          />
          <div
            id={navId}
            className="relative z-[1] flex h-full w-[min(100%,18rem)] flex-col bg-sidebar shadow-lg"
          >
            <Sidebar
              onNavigate={() => setMobileNavOpen(false)}
              forceExpanded
              onRequestClose={() => setMobileNavOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-1 border-b border-border bg-surface-1/60 md:border-0 md:bg-transparent">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="ml-2 touch-target md:hidden"
            aria-label="Open navigation"
            aria-expanded={navOpen}
            aria-controls={navId}
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu className="h-4 w-4" aria-hidden />
          </Button>
          <div className="min-w-0 flex-1">
            <Topbar title={title} />
          </div>
        </div>
        <main className="scrollbar-thin flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
