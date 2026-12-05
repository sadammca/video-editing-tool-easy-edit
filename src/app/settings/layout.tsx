import { AppShell } from "@/components/layout/app-shell";
import { WorkspaceGate } from "@/features/workspace/workspace-gate";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell title="Settings">
      <WorkspaceGate>{children}</WorkspaceGate>
    </AppShell>
  );
}
