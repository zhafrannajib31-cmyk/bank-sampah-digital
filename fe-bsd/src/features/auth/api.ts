import { API_BASE_URL, request } from "@/lib/api";
import { clearSession, getRefreshToken, saveSession, type AuthSession } from "@/lib/auth";
import { getSupabase, isSupabaseEnabled } from "@/lib/supabase/client";
import "./mock-auth";

const useSupabaseAuth =
  isSupabaseEnabled && process.env.NEXT_PUBLIC_AUTH_PROVIDER !== "backend";

export type AuthResponse = AuthSession & { expiresIn: number };

type AppUser = { id: string; name: string; email: string; phone?: string | null; role: "nasabah" | "petugas" | "admin" | "offtaker"; status: string };

async function loadProfile(userId: string): Promise<AppUser> {
  const sb = getSupabase();
  const { data, error } = await sb.from("users").select("id,name,email,phone,role,status").eq("auth_user_id", userId).single();
  if (error || !data) {
    // Fallback: coba link otomatis (email sama) lalu baca ulang.
    await sb.rpc("link_my_account");
    const retry = await sb.from("users").select("id,name,email,phone,role,status").eq("auth_user_id", userId).single();
    if (retry.error || !retry.data) throw new Error("Profil akun tidak ditemukan. Hubungi admin.");
    return retry.data as AppUser;
  }
  return data as AppUser;
}

function toSession(user: AppUser, accessToken: string, refreshToken: string): AuthSession {
  return {
    user: { id: user.id, name: user.name, email: user.email ?? "", role: user.role, status: user.status },
    accessToken,
    refreshToken,
  };
}

export async function login(body: { email: string; password: string }) {
  if (useSupabaseAuth) {
    const sb = getSupabase();
    const { data, error } = await sb.auth.signInWithPassword({ email: body.email, password: body.password });
    if (error || !data.session || !data.user) throw new Error(error?.message ?? "Email/telepon atau kata sandi salah");
    const profile = await loadProfile(data.user.id);
    const session = toSession(profile, data.session.access_token, data.session.refresh_token);
    saveSession(session);
    return { ...session, expiresIn: data.session.expires_in ?? 3600 };
  }
  const session = await request<AuthResponse>("/auth/login", { method: "POST", body });
  saveSession(session);
  return session;
}

export async function register(body: {
  name: string;
  email: string;
  phone: string;
  password: string;
}) {
  if (useSupabaseAuth) {
    const sb = getSupabase();
    const { data, error } = await sb.auth.signUp({
      email: body.email,
      password: body.password,
      options: { data: { name: body.name, phone: body.phone } },
    });
    if (error || !data.user) throw new Error(error?.message ?? "Registrasi gagal.");
    // Profil bisnis dibuat via RPC/trigger di Supabase (lihat SQL). Fallback: insert profil minimal jika policy mengizinkan.
    // Setelah signUp, sesi mungkin perlu konfirmasi email tergantung setting Supabase; untuk demo UAS sebaiknya non-aktifkan konfirmasi email.
    if (data.session) {
      try { await sb.rpc("link_my_account"); } catch { /* profil mungkin belum ada */ }
      try {
        const profile = await loadProfile(data.user.id);
        const session = toSession(profile, data.session.access_token, data.session.refresh_token);
        saveSession(session);
        return { ...session, expiresIn: data.session.expires_in ?? 3600 };
      } catch { /* fallback di bawah */ }
    }
    return { user: { id: data.user.id, name: body.name, email: body.email, role: "nasabah" as const, status: "active" }, accessToken: data.session?.access_token ?? "", refreshToken: data.session?.refresh_token ?? "", expiresIn: data.session?.expires_in ?? 0 };
  }
  const session = await request<AuthResponse>("/auth/register", { method: "POST", body });
  saveSession(session);
  return session;
}

/** URL login Google. Supabase mode: mulai OAuth Supabase. */
export async function googleLoginUrl(next?: string) {
  if (useSupabaseAuth) {
    const sb = getSupabase();
    const redirectTo = `${window.location.origin}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;
    const { data, error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) throw new Error(error.message);
    return data.url;
  }
  if (!API_BASE_URL) return null;
  const query = next ? `?${new URLSearchParams({ next })}` : "";
  return `${API_BASE_URL}/auth/google${query}`;
}

export function forgotPassword(body: { email: string }) {
  if (useSupabaseAuth) {
    const sb = getSupabase();
    return sb.auth.resetPasswordForEmail(body.email, { redirectTo: `${window.location.origin}/reset-password` }).then(({ error }) => {
      if (error) throw new Error(error.message);
      return { sent: true };
    });
  }
  return request<{ sent: boolean }>("/auth/forgot-password", { method: "POST", body });
}

export function changePassword(body: { currentPassword: string; newPassword: string }) {
  if (useSupabaseAuth) {
    const sb = getSupabase();
    return sb.auth.updateUser({ password: body.newPassword }).then(({ error }) => {
      if (error) throw new Error(error.message);
      return { changed: true };
    });
  }
  // NestJS backend tidak punya endpoint ini; dipertahankan sebagai fallback error terkontrol.
  return request<{ changed: boolean }>("/auth/change-password", { method: "POST", body });
}

export async function logout() {
  try {
    if (useSupabaseAuth) {
      await getSupabase().auth.signOut();
    } else {
      await request<null>("/auth/logout", {
        method: "POST",
        body: { refreshToken: getRefreshToken() },
      });
    }
  } finally {
    clearSession();
  }
}

/** Ambil sesi Supabase (hasil OAuth redirect / session tersimpan) lalu buat sesi lokal app. */
export async function syncSupabaseSession() {
  if (!useSupabaseAuth) return null;
  const sb = getSupabase();
  const { data } = await sb.auth.getSession();
  const session = data.session;
  const user = session?.user;
  if (!session || !user) return null;
  const profile = await loadProfile(user.id);
  const local = toSession(profile, session.access_token, session.refresh_token);
  saveSession(local);
  return local;
}
