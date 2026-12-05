import { AppShell } from "@/components/layout/app-shell";

export default function HelpLayout({ children }: { children: React.ReactNode }) {
  return <AppShell title="Help & Support">{children}</AppShell>;
}
