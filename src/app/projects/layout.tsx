import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceGate } from "@/features/workspace/workspace-gate";

export default function ProjectsLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell title="Projects">
      <WorkspaceGate>{children}</WorkspaceGate>
    </AppShell>
  );
}
