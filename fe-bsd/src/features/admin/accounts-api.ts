import { FunctionsHttpError } from "@supabase/supabase-js";
import { request } from "@/lib/api";
import { getSupabase, isSupabaseEnabled } from "@/lib/supabase/client";

const useSupabase = isSupabaseEnabled && process.env.NEXT_PUBLIC_AUTH_PROVIDER !== "backend";

export interface AdminAccount {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "nasabah" | "petugas" | "admin";
  status: "active" | "inactive";
  createdAt: string;
  unitStaffs: { unitId: string; status: string }[];
}

type Row = Record<string, unknown>;
const row = (v: unknown): Row => (v && typeof v === "object" ? (v as Row) : {});
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

function mapAccount(r: Row): AdminAccount {
  return {
    id: String(r.id),
    name: String(r.name ?? ""),
    email: String(r.email ?? ""),
    phone: r.phone == null ? null : String(r.phone),
    role: r.role as AdminAccount["role"],
    status: r.status as AdminAccount["status"],
    createdAt: String(r.created_at ?? r.createdAt ?? ""),
    unitStaffs: rows(r.unit_staff ?? r.unit_staffs ?? r.unitStaffs).map((s) => ({
      unitId: String(s.unit_id ?? s.unitId ?? ""),
      status: String(s.status ?? ""),
    })),
  };
}

export const adminAccountsApi = {
  list: async (signal?: AbortSignal) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("users").select("id,name,email,phone,role,status,created_at,unit_staff(unit_id,status)").order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapAccount);
    }
    return request<AdminAccount[]>("/users", { signal });
  },
  create: async (body: { name: string; email: string; phone: string; password: string; role: "petugas" | "admin"; unitId?: string }) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().functions.invoke("admin-create-user", { body });
      if (error) {
        let message = error.message;
        if (error instanceof FunctionsHttpError) {
          try {
            const payload = await error.context.json();
            if (payload?.message) message = payload.message;
          } catch { /* body bukan JSON */ }
        }
        throw new Error(message);
      }
      const created = row(data);
      if (created.message && !created.id) throw new Error(String(created.message));
      return mapAccount(created);
    }
    return request<AdminAccount>("/users", { method: "POST", body });
  },
  setStatus: async (id: string, status: "active" | "inactive") => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("users").update({ status }).eq("id", id).select("id,name,email,phone,role,status,created_at,unit_staff(unit_id,status)").single();
      if (error) throw new Error(error.message);
      return mapAccount(data);
    }
    return request<AdminAccount>(`/users/${id}/aktifasi`, { method: "PATCH", body: { status } });
  },
};
