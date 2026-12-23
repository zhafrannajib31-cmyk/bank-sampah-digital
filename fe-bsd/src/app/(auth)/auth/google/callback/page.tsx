"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { isRole, postLoginPath, saveSession, type SessionUser } from "@/lib/auth";
import { AuthHeading, AuthScreen } from "@/features/auth/auth-ui";

/** Menerima sesi dari callback be-bsd (fragment URL), menyimpannya, lalu masuk ke halaman peran. */
export default function GoogleCallbackPage() {
  const router = useRouter();
  const handled = useRef(false);

  useEffect(() => {
    // StrictMode dev menjalankan effect dua kali; proses hash hanya sekali.
    if (handled.current) return;
    handled.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get("accessToken");
    const refreshToken = params.get("refreshToken");
    const next = params.get("next") || undefined;
    let user: SessionUser | null = null;
    try {
      user = JSON.parse(params.get("user") ?? "null") as SessionUser | null;
    } catch {
      user = null;
    }

    // Token sudah dipindahkan ke localStorage; jangan biarkan tetap di address bar.
    window.history.replaceState(null, "", window.location.pathname);
    if (!accessToken || !refreshToken || !user || !isRole(user.role)) {
      router.replace(`/login?google_error=${encodeURIComponent("Login Google gagal. Silakan coba lagi.")}`);
      return;
    }

    saveSession({ accessToken, refreshToken, user });
    if (next === "/admin" && user.role !== "admin") {
      router.replace(
        `/login?next=%2Fadmin&google_error=${encodeURIComponent("Akun Google ini belum memiliki role Admin. Gunakan akun Admin yang sudah diaktifkan.")}`,
      );
      return;
    }
    router.replace(postLoginPath(next, user.role));
  }, [router]);

  return (
    <AuthScreen logoTop={120}>
      <AuthHeading title="Masuk dengan Google" subtitle="Memproses akun Google Anda…" />
    </AuthScreen>
  );
}
