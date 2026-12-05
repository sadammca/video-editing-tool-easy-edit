import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceGate } from "@/features/workspace/workspace-gate";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell title="Dashboard">
      <WorkspaceGate>{children}</WorkspaceGate>
    </AppShell>
  );
}
