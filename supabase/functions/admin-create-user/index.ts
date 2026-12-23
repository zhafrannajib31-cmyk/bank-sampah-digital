// Edge Function: admin membuat akun petugas/admin (Supabase Auth + profil public.users).
// Deploy: Dashboard > Deploy a new function > via editor, nama function: admin-create-user.
// Backend memakai withSupabase auth:"user" => JWT nasabah/admin diverifikasi; verify_jwt biarkan aktif.
import { createClient } from "npm:@supabase/supabase-js@2";
import { withSupabase } from "jsr:@supabase/server@^1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region",
};

// New API keys (sb_secret_...) menggantikan legacy JWT SUPABASE_SERVICE_ROLE_KEY yang bisa dicabut.
function serviceKey(): { key: string; source: string; kind: string } {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const map = JSON.parse(raw);
      if (map?.default) {
        return { key: map.default, source: "SUPABASE_SECRET_KEYS.default", kind: map.default.startsWith("sb_secret_") ? "secret" : "jwt" };
      }
    } catch { /* ignore */ }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return { key: legacy, source: "SUPABASE_SERVICE_ROLE_KEY", kind: legacy.startsWith("eyJ") ? "jwt" : "other" };
  throw new Error("Service role key tidak tersedia di environment Edge Function.");
}

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try {
      const userId = ctx.userClaims?.id;
      const callerEmail = ctx.userClaims?.email;
      if (!userId) {
        return Response.json({ message: "Tidak terautentikasi." }, { status: 401, headers: cors });
      }

      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const svc = serviceKey();
      const admin = createClient(supabaseUrl, svc.key, { auth: { persistSession: false, autoRefreshToken: false } });

      const fields = "id,role,status,email,auth_user_id";
      let { data: actor, error: actorError } = await admin
        .from("users")
        .select(fields)
        .eq("auth_user_id", userId)
        .maybeSingle();
      // Profil lama bisa belum punya auth_user_id; cocokkan email dari JWT yang sudah terverifikasi.
      if (!actor && callerEmail) {
        const byEmail = await admin.from("users").select(fields).ilike("email", callerEmail).maybeSingle();
        actor = byEmail.data;
        if (actor && !actor.auth_user_id) {
          await admin.from("users").update({ auth_user_id: userId }).eq("id", actor.id);
        }
      }
      if (!actor) {
        const hint = actorError?.message?.includes("permission denied") ? ` [key:${svc.source},kind:${svc.kind}]` : "";
        return Response.json(
          { message: `Profil admin tidak ditemukan (uid ${userId})${actorError ? `: ${actorError.message}` : ""}${hint}.` },
          { status: 403, headers: cors },
        );
      }
      if (actor.role !== "admin" || actor.status !== "active") {
        return Response.json(
          { message: `Akses admin diperlukan (role=${actor.role}, status=${actor.status}).` },
          { status: 403, headers: cors },
        );
      }

      const body = await req.json();
      const { name, email, phone, password, role, unitId } = body ?? {};
      if (!name || !email || !password || !role) {
        return Response.json({ message: "Data akun tidak lengkap." }, { status: 400, headers: cors });
      }
      if (!["petugas", "admin"].includes(role)) {
        return Response.json({ message: "Role tidak valid." }, { status: 400, headers: cors });
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name },
      });
      if (createErr || !created.user) {
        return Response.json({ message: createErr?.message ?? "Gagal membuat akun auth." }, { status: 400, headers: cors });
      }

      const { data: profile, error: upErr } = await admin
        .from("users")
        .upsert({
          auth_user_id: created.user.id,
          name,
          email,
          phone: phone || null,
          role,
          status: "active",
          password_hash: "supabase-auth",
          updated_at: new Date().toISOString(),
        }, { onConflict: "email" })
        .select("id,name,email,phone,role,status,created_at")
        .single();
      if (upErr) return Response.json({ message: upErr.message }, { status: 400, headers: cors });

      if (role === "petugas" && unitId) {
        await admin.from("unit_staff").upsert(
          { user_id: profile.id, unit_id: unitId, status: "active" },
          { onConflict: "user_id,unit_id" },
        );
      }

      return Response.json(profile, { headers: cors });
    } catch (e) {
      return Response.json({ message: e instanceof Error ? e.message : "Terjadi kesalahan." }, { status: 500, headers: cors });
    }
  }),
};
