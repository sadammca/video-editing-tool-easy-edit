import type { Metadata, Viewport } from "next";

import { PlatformProvider } from "@/components/providers/platform-provider";
import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { ProjectsProvider } from "@/features/projects/projects-provider";
import { ProjectCreationProvider } from "@/features/projects/project-creation-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { APP_CONFIG } from "@/config/app";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: APP_CONFIG.name,
    template: `%s · ${APP_CONFIG.name}`,
  },
  description: APP_CONFIG.description,
  applicationName: APP_CONFIG.name,
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }, { url: "/favicon.png", sizes: "32x32" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#101114",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body>
        <PlatformProvider>
          <WorkspaceProvider>
            <ProjectsProvider>
              <ProjectCreationProvider>
                <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
              </ProjectCreationProvider>
            </ProjectsProvider>
          </WorkspaceProvider>
        </PlatformProvider>
      </body>
    </html>
  );
}
