import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center gap-2 bg-background p-4 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      Loading Video Studio…
    </div>
  );
}
