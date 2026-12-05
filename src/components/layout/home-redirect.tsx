"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { APP_CONFIG } from "@/config/app";

/**
 * Client-side redirect keeps the root route compatible with static export
 * (server `redirect()` is not used at build time).
 */
export function HomeRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace(APP_CONFIG.routes.dashboard);
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <p className="text-sm text-muted-foreground">
        Opening dashboard…{" "}
        <Link href={APP_CONFIG.routes.dashboard} className="text-primary underline">
          Continue
        </Link>
      </p>
    </div>
  );
}
