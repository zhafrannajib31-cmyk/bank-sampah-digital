import { request } from "@/lib/api";
import { toDeposit, type ApiCategory, type ApiDeposit, type ApiTrackingResponse } from "@/features/nasabah/api";
import type { Deposit, PickupStatus } from "@/features/nasabah/types";
import { getSupabase, isSupabaseEnabled } from "@/lib/supabase/client";
import { sbRpc } from "@/lib/supabase/api";

const useSupabase = isSupabaseEnabled && process.env.NEXT_PUBLIC_AUTH_PROVIDER !== "backend";

/** Respons `GET /deposits/petugas`: pengajuan unit + identitas nasabah pengaju. */
export interface ApiPetugasDeposit extends ApiDeposit {
  customerName: string | null;
  customerPhone: string | null;
  finalTotal: string | null;
}

export function toPetugasDeposit(deposit: ApiPetugasDeposit): Deposit {
  const base = toDeposit(deposit);
  return {
    ...base,
    customerName: deposit.customerName ?? "Nasabah",
    finalTotal: deposit.finalTotal === null ? base.finalTotal : Number(deposit.finalTotal),
  };
}

/** Respons `POST /deposits/:id/value`: nilai final dihitung be-bsd. */
export interface ApiDepositValue {
  totalWeight: string;
  totalValue: string;
  items: {
    id: string;
    categoryId: string;
    actualWeight: string;
    unitPriceSnapshot: string;
    lineTotal: string;
  }[];
}

/** Respons `POST /deposits/:id/confirm`. */
export interface ApiConfirmedTransaction {
  id: string;
  depositId: string;
  totalValue: string;
  confirmedAt: string;
  status: string;
}

type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" ? (v as Row) : {});
const list = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const optStr = (v: unknown): string | null => (v == null ? null : String(v));

export const petugasApi = {
  deposits: async () => {
    if (useSupabase) {
      const sb = getSupabase();
      const { data, error } = await sb
        .from("deposits")
        .select("*, unit:bank_sampah_units(name,address), customer:users!deposits_customer_id_fkey(name,phone), items:deposit_items(*, category:waste_categories(name)), trackings:pickup_trackings(*), courier:users!deposits_courier_id_fkey(name,phone)")
        .order("submitted_at", { ascending: false });
      if (error) throw new Error(error.message);
      return ((data ?? []) as Row[]).map((d) => {
        const unit = obj(d.unit);
        const customer = obj(d.customer);
        return {
          id: String(d.id),
          code: String(d.id).slice(0, 8).toUpperCase(),
          unitId: String(d.unit_id),
          unitName: optStr(unit.name),
          unitAddress: optStr(unit.address),
          depositMethod: d.deposit_method,
          status: d.status,
          pickupStatus: d.pickup_status,
          pickupAddress: d.pickup_address,
          pickupLatitude: d.pickup_latitude,
          pickupLongitude: d.pickup_longitude,
          pickupNotes: d.pickup_notes,
          scheduledPickupAt: d.scheduled_pickup_at,
          pickupFee: String(d.pickup_fee ?? 0),
          qrToken: d.qr_token,
          qrExpiresAt: d.qr_expires_at,
          submittedAt: d.submitted_at,
          completedAt: d.completed_at,
          cancelledAt: d.cancelled_at ?? null,
          cancellationReason: d.cancellation_reason,
          customerName: optStr(customer.name),
          customerPhone: optStr(customer.phone),
          finalTotal: null,
          estimatedTotal: null,
          items: list(d.items).map((it) => ({
            id: String(it.id),
            categoryId: String(it.category_id),
            categoryName: optStr(obj(it.category).name),
            estimatedWeight: String(it.estimated_weight ?? 0),
            actualWeight: optStr(it.actual_weight),
            unitPriceSnapshot: optStr(it.unit_price_snapshot),
            lineTotal: optStr(it.line_total),
            inspectionStatus: it.inspection_status,
          })),
          trackings: list(d.trackings).map((t) => ({
            id: String(t.id),
            status: t.status,
            latitude: t.latitude,
            longitude: t.longitude,
            etaMinutes: t.eta_minutes,
            note: t.note,
            isSimulated: t.is_simulated,
            createdAt: t.created_at,
          })),
        };
      }) as unknown as ApiPetugasDeposit[];
    }
    return request<ApiPetugasDeposit[]>("/deposits/petugas");
  },
  acceptDeposit: (id: string) =>
    useSupabase
      ? sbRpc<ApiPetugasDeposit>("accept_deposit", { p_deposit_id: id })
      : request<ApiPetugasDeposit>(`/deposits/${id}/status`, { method: "PATCH" }),
  updateWeight: (
    id: string,
    items: { itemId: string; actualWeight: string; categoryId?: string }[],
  ) =>
    useSupabase
      ? sbRpc<ApiPetugasDeposit>("set_deposit_weights", { p_deposit_id: id, p_items: items })
      : request<ApiPetugasDeposit>(`/deposits/${id}/weight`, { method: "PATCH", body: { items } }),
  value: (id: string) =>
    useSupabase
      ? sbRpc<ApiDepositValue>("calculate_deposit_value", { p_deposit_id: id })
      : request<ApiDepositValue>(`/deposits/${id}/value`, { method: "POST" }),
  confirm: (id: string, idempotencyKey: string) =>
    useSupabase
      ? sbRpc<ApiConfirmedTransaction>("confirm_deposit", { p_deposit_id: id, p_idempotency_key: idempotencyKey })
      : request<ApiConfirmedTransaction>(`/deposits/${id}/confirm`, {
          method: "POST",
          body: { idempotencyKey },
          idempotencyKey,
        }),
  reject: (id: string, reason: string) =>
    useSupabase
      ? sbRpc<ApiPetugasDeposit>("reject_deposit", { p_deposit_id: id, p_reason: reason })
      : request<ApiPetugasDeposit>(`/deposits/${id}/tolak`, { method: "PATCH", body: { reason } }),
  assignCourier: (id: string) =>
    useSupabase
      ? sbRpc<ApiTrackingResponse>("assign_courier", { p_deposit_id: id })
      : request<ApiTrackingResponse>(`/deposits/${id}/assign-courier`, { method: "PATCH" }),
  updateTracking: (
    id: string,
    payload: { status: PickupStatus; etaMinutes?: number; note?: string },
  ) =>
    useSupabase
      ? sbRpc<ApiTrackingResponse>("update_pickup_tracking", {
          p_deposit_id: id,
          p_status: payload.status,
          p_eta_minutes: payload.etaMinutes ?? null,
          p_note: payload.note ?? null,
        })
      : request<ApiTrackingResponse>(`/deposits/${id}/tracking`, { method: "PATCH", body: payload }),
  verifyQr: (id: string, qrToken: string) =>
    useSupabase
      ? sbRpc<{ valid: boolean; depositId: string; code: string; verifiedAt: string }>("verify_deposit_qr", {
          p_deposit_id: id,
          p_qr_token: qrToken,
        })
      : request<{ valid: boolean; depositId: string; code: string; verifiedAt: string }>(
          `/deposits/${id}/verify-qr`,
          { method: "POST", body: { qrToken } },
        ),
  categories: async () => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("waste_categories").select("id,name,description,status");
      if (error) throw new Error(error.message);
      return (data ?? []) as ApiCategory[];
    }
    return request<ApiCategory[]>("/waste-categories");
  },
};
