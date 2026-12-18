"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { syncSupabaseSession } from "@/features/auth/api";
import { postLoginPath } from "@/lib/auth";

export default function HomePage() {
  const router = useRouter();
  useEffect(() => {
    syncSupabaseSession()
      .then((s) => router.replace(s ? postLoginPath(undefined, s.user.role) : "/login"))
      .catch(() => router.replace("/login"));
  }, [router]);
  return null;
}
