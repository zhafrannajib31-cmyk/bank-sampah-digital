import { request } from "@/lib/api";
import { getSupabase, isSupabaseEnabled } from "@/lib/supabase/client";
import { sbRpc } from "@/lib/supabase/api";
import type {
  BankUnit,
  Deposit,
  DepositDraft,
  DepositStatus,
  NasabahProfile,
  PickupStatus,
  PickupTrackingPoint,
  WasteCategory,
} from "./types";

/** Query daftar unit yang didukung be-bsd (BSD-45). */
export interface UnitQuery {
  search?: string;
  publicationStatus?: "draft" | "published" | "unpublished";
  serviceStatus?: "open" | "closed" | "temporarily_closed";
}

/** Bentuk respons be-bsd (angka desimal dikirim sebagai string). */
export interface ApiUnit {
  id: string;
  name: string;
  address: string;
  operatingHours: Record<string, string> | null;
  contactPhone: string | null;
  serviceStatus: "open" | "closed" | "temporarily_closed";
  publicationStatus: "draft" | "published" | "unpublished";
}

export interface ApiCategory {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "inactive";
}

export interface ApiPrice {
  unitId: string | null;
  categoryId: string;
  pricePerKg: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "active" | "inactive";
}

export interface ApiDepositItem {
  id: string;
  categoryId: string;
  categoryName: string | null;
  estimatedWeight: string;
  actualWeight: string | null;
  unitPriceSnapshot: string | null;
  pricePerKg: string | null;
  estimatedValue: string | null;
}

export interface ApiDeposit {
  id: string;
  code: string;
  unitId: string;
  unitName: string | null;
  unitAddress: string | null;
  depositMethod?: "dropoff" | "pickup";
  status: DepositStatus;
  pickupStatus?: PickupStatus | null;
  pickupAddress?: string | null;
  pickupLatitude?: string | null;
  pickupLongitude?: string | null;
  pickupNotes?: string | null;
  scheduledPickupAt?: string | null;
  pickupFee?: string;
  dryWasteConfirmed?: boolean;
  wastePhotoUrl?: string | null;
  courierName?: string | null;
  courierPhone?: string | null;
  qrToken?: string | null;
  qrExpiresAt?: string | null;
  submittedAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  notes?: string | null;
  estimatedTotal: string;
  estimatedNetTotal?: string;
  items: ApiDepositItem[];
  trackings?: PickupTrackingPoint[];
}

export interface ApiTransaction {
  id: string;
  depositId: string;
  totalValue: string;
  pickupFee?: string;
  netValue?: string;
  confirmedAt: string;
  saldo: string;
}

export interface ApiTrackingResponse {
  depositId: string;
  code: string;
  depositMethod: "dropoff" | "pickup";
  pickupStatus: PickupStatus | null;
  pickupAddress: string | null;
  pickupLatitude: string | null;
  pickupLongitude: string | null;
  scheduledPickupAt: string | null;
  pickupFee: string;
  unit: { id: string; name: string; address: string; latitude: string | null; longitude: string | null } | null;
  courier: { id: string; name: string; phone: string | null } | null;
  isSimulated: boolean;
  trackings: PickupTrackingPoint[];
}

export type WithdrawalChannel = "gopay" | "ovo" | "shopeepay" | "bank_transfer";

export interface ApiWithdrawal {
  id: string;
  amount: string;
  channel: WithdrawalChannel;
  accountNumber: string;
  accountName: string;
  status: string;
  providerRef: string | null;
  isSimulated: boolean;
  processedAt: string | null;
  createdAt: string;
}

export interface ApiPromoClaim {
  id: string;
  promoType: "welcome_bonus" | "referral_bonus";
  amount: string;
  referenceCode: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface ApiWithdrawalSummary {
  saldo: string;
  isSimulatedGateway: boolean;
  referralCode: string | null;
  promo: {
    welcomeClaimed: boolean;
    welcomeRemainingSlots: number;
    welcomeBonusAmount: string;
    referralClaimed: boolean;
  };
  promos: ApiPromoClaim[];
  withdrawals: ApiWithdrawal[];
}

export interface WithdrawalInput {
  amount: string;
  channel: WithdrawalChannel;
  accountNumber: string;
  accountName: string;
  idempotencyKey: string;
}

/** Baris mentah PostgREST Supabase (kolom snake_case, angka bisa number/string). */
interface SbNamedRow {
  name: string;
}

interface SbPriceRow {
  unit_id: string | null;
  category_id: string;
  price_per_kg: number | string;
  effective_from: string;
  effective_to: string | null;
  status: "active" | "inactive";
}

interface SbDepositItemRow {
  id: string;
  category_id: string;
  category: SbNamedRow | null;
  estimated_weight: number | string;
  actual_weight: number | string | null;
  unit_price_snapshot: number | string | null;
}

interface SbTrackingRow {
  id: string;
  status: PickupStatus;
  note: string | null;
  eta_minutes: number | null;
  latitude: number | string | null;
  longitude: number | string | null;
  is_simulated: boolean;
  created_at: string;
}

interface SbDepositRow {
  id: string;
  unit_id: string;
  unit: (SbNamedRow & { address: string }) | null;
  deposit_method: "dropoff" | "pickup";
  status: DepositStatus;
  pickup_status: PickupStatus | null;
  pickup_address: string | null;
  pickup_latitude: number | string | null;
  pickup_longitude: number | string | null;
  pickup_notes: string | null;
  scheduled_pickup_at: string | null;
  pickup_fee: number | string | null;
  dry_waste_confirmed: boolean;
  waste_photo_url: string | null;
  courier: { name: string; phone: string | null } | null;
  qr_token: string | null;
  qr_expires_at: string | null;
  submitted_at: string;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  notes: string | null;
  items: SbDepositItemRow[];
  trackings: SbTrackingRow[];
}

interface SbTransactionRow {
  id: string;
  deposit_id: string;
  total_value: number | string;
  pickup_fee: number | string | null;
  net_value: number | string | null;
  confirmed_at: string;
}

interface SbPromoRow {
  id: string;
  promo_type: "welcome_bonus" | "referral_bonus";
  amount: number | string;
  reference_code: string | null;
  is_simulated: boolean | null;
  created_at: string;
}

interface SbWithdrawalRow {
  id: string;
  amount: number | string;
  channel: WithdrawalChannel;
  account_number: string;
  account_name: string;
  status: string;
  provider_ref: string | null;
  is_simulated: boolean | null;
  processed_at: string | null;
  created_at: string;
}

interface SbProfileRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: string;
  status: string;
  referral_code: string | null;
  created_at: string;
}

interface SbTrackingDepositRow {
  id: string;
  deposit_method: "dropoff" | "pickup";
  pickup_status: PickupStatus | null;
  pickup_address: string | null;
  pickup_latitude: number | string | null;
  pickup_longitude: number | string | null;
  scheduled_pickup_at: string | null;
  pickup_fee: number | string | null;
  unit: { id: string; name: string; address: string; latitude: number | string | null; longitude: number | string | null } | null;
  courier: { id: string; name: string; phone: string | null } | null;
  trackings: SbTrackingRow[];
}

const num = (value: string | null): number | null => (value === null ? null : Number(value));

/** Jam operasional pertama sebagai ringkasan kartu: "08.00 â€“ 15.00". */
function shortHours(hours: Record<string, string> | null): string {
  const first = hours ? Object.values(hours)[0] : undefined;
  return first ? first.replace(/:/g, ".").replace("-", " â€“ ").replace(/\s+/g, " ").trim() : "Jam menyusul";
}

export function toUnit(unit: ApiUnit, categoryIds: string[]): BankUnit {
  return {
    id: unit.id,
    name: unit.name,
    address: unit.address,
    hours: unit.operatingHours
      ? Object.entries(unit.operatingHours)
          .map(([day, range]) => `${day} ${range}`)
          .join(" Â· ")
      : "Belum diisi",
    shortHours: shortHours(unit.operatingHours),
    phone: unit.contactPhone ?? "-",
    distanceKm: undefined,
    isOpen: unit.serviceStatus === "open",
    categoryIds,
  };
}

export function toCategory(category: ApiCategory, price: ApiPrice | undefined): WasteCategory {
  return {
    id: category.id,
    name: category.name,
    pricePerKg: price ? Number(price.pricePerKg) : null,
    note: category.description ?? "",
  };
}

export function toDeposit(deposit: ApiDeposit, transaction?: ApiTransaction): Deposit {
  const pickupFee = deposit.pickupFee ? Number(deposit.pickupFee) : 0;
  return {
    id: deposit.id,
    code: deposit.code,
    unitId: deposit.unitId,
    unitName: deposit.unitName ?? "Eco Trade",
    unitAddress: deposit.unitAddress ?? "",
    status: deposit.status,
    method: deposit.depositMethod === "pickup" ? "pickup" : "antar",
    pickupStatus: deposit.pickupStatus ?? null,
    pickupAddress: deposit.pickupAddress ?? undefined,
    pickupLatitude: deposit.pickupLatitude ?? null,
    pickupLongitude: deposit.pickupLongitude ?? null,
    pickupNotes: deposit.pickupNotes ?? undefined,
    scheduledPickupAt: deposit.scheduledPickupAt ?? undefined,
    pickupFee,
    courierName: deposit.courierName ?? undefined,
    courierPhone: deposit.courierPhone ?? undefined,
    qrToken: deposit.qrToken ?? null,
    qrExpiresAt: deposit.qrExpiresAt ?? null,
    customerNote: deposit.notes ?? deposit.pickupNotes ?? undefined,
    submittedAt: deposit.submittedAt,
    estimatedTotal: Number(deposit.estimatedTotal),
    estimatedNetTotal: deposit.estimatedNetTotal ? Number(deposit.estimatedNetTotal) : undefined,
    finalTotal: transaction ? Number(transaction.totalValue) : undefined,
    finalNetTotal: transaction?.netValue ? Number(transaction.netValue) : undefined,
    completedAt: transaction?.confirmedAt,
    cancellationReason: deposit.cancellationReason ?? undefined,
    cancelledAt: deposit.cancelledAt ?? undefined,
    trackings: deposit.trackings,
    items: deposit.items.map((item) => ({
      id: item.id,
      categoryId: item.categoryId,
      categoryName: item.categoryName ?? "Kategori",
      estimatedWeight: Number(item.estimatedWeight),
      estimatedValue: num(item.estimatedValue) ?? 0,
      actualWeight: num(item.actualWeight) ?? undefined,
      pricePerKg: num(item.pricePerKg) ?? undefined,
      unitPriceSnapshot: num(item.unitPriceSnapshot) ?? undefined,
    })),
    events: [],
  };
}

/** Harga aktif: harga unit menimpa harga global (sama dengan aturan be-bsd). */
export function resolvePrice(
  prices: ApiPrice[],
  categoryId: string,
  unitId?: string,
): ApiPrice | undefined {
  const forCategory = prices.filter((price) => price.categoryId === categoryId);
  return (
    forCategory.find((price) => price.unitId === unitId) ??
    forCategory.find((price) => price.unitId === null)
  );
}

async function uploadDepositPhoto(file: File): Promise<{ url: string }> {
  if (isSupabaseEnabled) {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `deposits/${crypto.randomUUID()}.${ext}`;
    const sb = getSupabase();
    const { error } = await sb.storage.from("deposit-photos").upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw new Error(error.message);
    const { data } = sb.storage.from("deposit-photos").getPublicUrl(path);
    return { url: data.publicUrl };
  }
  const body = new FormData();
  body.append("file", file);
  return request<{ url: string }>("/deposits/upload-photo", { method: "POST", body });
}

export const nasabahApi = {
  uploadDepositPhoto,
  units: async (query: UnitQuery = {}, signal?: AbortSignal) => {
    if (isSupabaseEnabled) {
      let q = getSupabase().from("bank_sampah_units").select("id,name,address,operating_hours,contact_phone,service_status,publication_status");
      if (query.search?.trim()) q = q.ilike("name", `%${query.search.trim()}%`);
      if (query.publicationStatus) q = q.eq("publication_status", query.publicationStatus);
      if (query.serviceStatus) q = q.eq("service_status", query.serviceStatus);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as ApiUnit[];
    }
    const params = new URLSearchParams();
    const search = query.search?.trim();
    if (search) params.set("search", search);
    if (query.publicationStatus) params.set("publicationStatus", query.publicationStatus);
    if (query.serviceStatus) params.set("serviceStatus", query.serviceStatus);
    const suffix = params.toString();
    return request<ApiUnit[]>(`/units${suffix ? `?${suffix}` : ""}`, { signal });
  },
  categories: async () => {
    if (isSupabaseEnabled) {
      const { data, error } = await getSupabase().from("waste_categories").select("id,name,description,status");
      if (error) throw new Error(error.message);
      return (data ?? []) as ApiCategory[];
    }
    return request<ApiCategory[]>("/waste-categories");
  },
  prices: async () => {
    if (isSupabaseEnabled) {
      const { data, error } = await getSupabase().from("waste_prices").select("unit_id,category_id,price_per_kg,effective_from,effective_to,status");
      if (error) throw new Error(error.message);
      return ((data ?? []) as SbPriceRow[]).map((p) => ({ unitId: p.unit_id, categoryId: p.category_id, pricePerKg: String(p.price_per_kg), effectiveFrom: p.effective_from, effectiveTo: p.effective_to, status: p.status })) as ApiPrice[];
    }
    return request<ApiPrice[]>("/waste-prices");
  },
  deposits: async () => {
    if (isSupabaseEnabled) {
      const sb = getSupabase();
      const { data, error } = await sb
        .from("deposits")
        .select("*, unit:bank_sampah_units(name,address), items:deposit_items(*, category:waste_categories(name)), trackings:pickup_trackings(*), courier:users!deposits_courier_id_fkey(name,phone)")
        .order("submitted_at", { ascending: false });
      if (error) throw new Error(error.message);
      return ((data ?? []) as SbDepositRow[]).map((d) => ({
        id: d.id,
        code: d.id.slice(0, 8).toUpperCase(),
        unitId: d.unit_id,
        unitName: d.unit?.name ?? null,
        unitAddress: d.unit?.address ?? null,
        depositMethod: d.deposit_method,
        status: d.status,
        pickupStatus: d.pickup_status,
        pickupAddress: d.pickup_address,
        pickupLatitude: d.pickup_latitude,
        pickupLongitude: d.pickup_longitude,
        pickupNotes: d.pickup_notes,
        scheduledPickupAt: d.scheduled_pickup_at,
        pickupFee: String(d.pickup_fee ?? 0),
        dryWasteConfirmed: d.dry_waste_confirmed,
        wastePhotoUrl: d.waste_photo_url,
        courierName: d.courier?.name ?? null,
        courierPhone: d.courier?.phone ?? null,
        qrToken: d.qr_token,
        qrExpiresAt: d.qr_expires_at,
        submittedAt: d.submitted_at,
        cancelledAt: d.cancelled_at,
        cancellationReason: d.cancellation_reason,
        notes: d.notes,
        estimatedTotal: String((d.items ?? []).reduce((s: number, it: SbDepositItemRow) => s + Number(it.estimated_weight ?? 0) * 0, 0)),
        estimatedNetTotal: "0",
        items: (d.items ?? []).map((it: SbDepositItemRow) => ({
          id: it.id,
          categoryId: it.category_id,
          categoryName: it.category?.name ?? null,
          estimatedWeight: String(it.estimated_weight ?? 0),
          actualWeight: it.actual_weight == null ? null : String(it.actual_weight),
          unitPriceSnapshot: it.unit_price_snapshot == null ? null : String(it.unit_price_snapshot),
          pricePerKg: it.unit_price_snapshot == null ? null : String(it.unit_price_snapshot),
          estimatedValue: null,
        })),
        trackings: (d.trackings ?? []).map((t: SbTrackingRow) => ({ id: t.id, status: t.status, note: t.note, etaMinutes: t.eta_minutes, latitude: t.latitude, longitude: t.longitude, isSimulated: t.is_simulated, createdAt: t.created_at })),
      })) as unknown as ApiDeposit[];
    }
    return request<ApiDeposit[]>("/deposits");
  },
  transactions: async () => {
    if (isSupabaseEnabled) {
      const sb = getSupabase();
      const { data, error } = await sb.from("transactions").select("id,deposit_id,total_value,pickup_fee,net_value,confirmed_at").order("confirmed_at", { ascending: false });
      if (error) throw new Error(error.message);
      const { data: { user } } = await sb.auth.getUser();
      let saldo = "0";
      if (user) {
        const { data: me } = await sb.from("users").select("saldo").eq("auth_user_id", user.id).single();
        if (me?.saldo != null) saldo = String(me.saldo);
      }
      return ((data ?? []) as SbTransactionRow[]).map((t) => ({ id: t.id, depositId: t.deposit_id, totalValue: String(t.total_value), pickupFee: String(t.pickup_fee ?? 0), netValue: String(t.net_value ?? t.total_value), confirmedAt: t.confirmed_at, saldo })) as ApiTransaction[];
    }
    return request<ApiTransaction[]>("/transactions");
  },
  withdrawals: async () => {
    if (isSupabaseEnabled) {
      const sb = getSupabase();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Sesi login tidak ditemukan.");
      const { data: me } = await sb.from("users").select("saldo,referral_code").eq("auth_user_id", user.id).single();
      const { data: withdrawals } = await sb.from("withdrawals").select("*").order("created_at", { ascending: false });
      const { data: promos } = await sb.from("promo_claims").select("*").order("created_at", { ascending: false });
      const promoList = (promos ?? []) as SbPromoRow[];
      const welcomeClaimed = promoList.some((p) => p.promo_type === "welcome_bonus");
      const referralClaimed = promoList.some((p) => p.promo_type === "referral_bonus");
      return {
        saldo: String(me?.saldo ?? 0),
        isSimulatedGateway: true,
        referralCode: (me as SbProfileRow | null)?.referral_code ?? null,
        promo: { welcomeClaimed, welcomeRemainingSlots: welcomeClaimed ? 0 : 1, welcomeBonusAmount: "15000", referralClaimed },
        promos: promoList.map((p) => ({ id: p.id, promoType: p.promo_type, amount: String(p.amount), referenceCode: p.reference_code ?? "", isSimulated: p.is_simulated ?? true, createdAt: p.created_at })),
        withdrawals: ((withdrawals ?? []) as SbWithdrawalRow[]).map((w) => ({ id: w.id, amount: String(w.amount), channel: w.channel, accountNumber: w.account_number, accountName: w.account_name, status: w.status, providerRef: w.provider_ref, isSimulated: w.is_simulated ?? true, processedAt: w.processed_at, createdAt: w.created_at })),
      } as ApiWithdrawalSummary;
    }
    return request<ApiWithdrawalSummary>("/withdrawals");
  },
  /** idempotencyKey dikirim di body (kontrak DTO) dan header (client API). */
  createWithdrawal: async (input: WithdrawalInput) => {
    if (isSupabaseEnabled) {
      return sbRpc<ApiWithdrawal & { saldo: string }>("create_withdrawal", {
        p_amount: input.amount,
        p_channel: input.channel,
        p_account_number: input.accountNumber,
        p_account_name: input.accountName,
        p_idempotency_key: input.idempotencyKey,
      });
    }
    return request<ApiWithdrawal & { saldo: string }>("/withdrawals", {
      method: "POST",
      body: input,
      idempotencyKey: input.idempotencyKey,
    });
  },
  claimWelcomeBonus: async () => {
    if (isSupabaseEnabled) return sbRpc<ApiWithdrawalSummary>("claim_welcome_bonus", { p_idempotency_key: crypto.randomUUID() });
    return request<ApiWithdrawalSummary>("/withdrawals/promo/welcome", { method: "POST" });
  },
  claimReferral: async (referralCode: string) => {
    if (isSupabaseEnabled) return sbRpc<ApiWithdrawalSummary>("claim_referral_bonus", { p_referral_code: referralCode, p_idempotency_key: crypto.randomUUID() });
    return request<ApiWithdrawalSummary>("/withdrawals/promo/referral", { method: "POST", body: { referralCode } });
  },
  createDeposit: async (draft: DepositDraft, idempotencyKey?: string) => {
    if (isSupabaseEnabled) {
      return sbRpc<ApiDeposit>("create_deposit", {
        payload: {
          unitId: draft.unitId,
          depositMethod: draft.depositMethod ?? "dropoff",
          pickupAddress: draft.depositMethod === "pickup" ? draft.pickupAddress : undefined,
          pickupLatitude: draft.depositMethod === "pickup" ? draft.pickupLatitude : undefined,
          pickupLongitude: draft.depositMethod === "pickup" ? draft.pickupLongitude : undefined,
          pickupNotes: draft.depositMethod === "pickup" ? draft.pickupNotes : undefined,
          scheduledPickupAt: draft.depositMethod === "pickup" ? draft.scheduledPickupAt : undefined,
          notes: draft.notes,
          dryWasteConfirmed: draft.dryWasteConfirmed === true,
          wastePhotoUrl: draft.wastePhotoUrl?.trim() || undefined,
          items: draft.items.map((item) => ({ categoryId: item.categoryId, estimatedWeight: String(item.estimatedWeight) })),
        },
        idempotency_key: idempotencyKey ?? crypto.randomUUID(),
      });
    }
    return request<ApiDeposit>("/deposits", {
      method: "POST",
      // be-bsd menerima berat estimasi sebagai string desimal dan menghitung pickupFee di server.
      body: {
        unitId: draft.unitId,
        depositMethod: draft.depositMethod ?? "dropoff",
        pickupAddress: draft.depositMethod === "pickup" ? draft.pickupAddress : undefined,
        pickupLatitude: draft.depositMethod === "pickup" ? draft.pickupLatitude : undefined,
        pickupLongitude: draft.depositMethod === "pickup" ? draft.pickupLongitude : undefined,
        pickupNotes: draft.depositMethod === "pickup" ? draft.pickupNotes : undefined,
        scheduledPickupAt: draft.depositMethod === "pickup" ? draft.scheduledPickupAt : undefined,
        notes: draft.notes,
        dryWasteConfirmed: draft.dryWasteConfirmed === true,
        wastePhotoUrl: draft.wastePhotoUrl?.trim() || undefined,
        items: draft.items.map((item) => ({ categoryId: item.categoryId, estimatedWeight: String(item.estimatedWeight) })),
      },
      idempotencyKey,
    });
  },
  tracking: async (id: string) => {
    if (isSupabaseEnabled) {
      const sb = getSupabase();
      const { data, error } = await sb.from("deposits").select("id,deposit_method,pickup_status,pickup_address,pickup_latitude,pickup_longitude,scheduled_pickup_at,pickup_fee,unit:bank_sampah_units(id,name,address,latitude,longitude),courier:users!deposits_courier_id_fkey(id,name,phone),trackings:pickup_trackings(*)").eq("id", id).single();
      if (error || !data) throw new Error(error?.message ?? "Setoran tidak ditemukan.");
      const d = data as unknown as SbTrackingDepositRow;
      return {
        depositId: d.id,
        code: d.id.slice(0, 8).toUpperCase(),
        depositMethod: d.deposit_method,
        pickupStatus: d.pickup_status,
        pickupAddress: d.pickup_address,
        pickupLatitude: d.pickup_latitude,
        pickupLongitude: d.pickup_longitude,
        scheduledPickupAt: d.scheduled_pickup_at,
        pickupFee: String(d.pickup_fee ?? 0),
        unit: d.unit ? { id: d.unit.id, name: d.unit.name, address: d.unit.address, latitude: d.unit.latitude ?? null, longitude: d.unit.longitude ?? null } : null,
        courier: d.courier ? { id: d.courier.id, name: d.courier.name, phone: d.courier.phone ?? null } : null,
        isSimulated: true,
        trackings: (d.trackings ?? []).map((t: SbTrackingRow) => ({ id: t.id, status: t.status, note: t.note, etaMinutes: t.eta_minutes, latitude: t.latitude, longitude: t.longitude, isSimulated: t.is_simulated, createdAt: t.created_at })),
      } as ApiTrackingResponse;
    }
    return request<ApiTrackingResponse>(`/deposits/${id}/tracking`);
  },
  refreshQr: async (id: string) => {
    if (isSupabaseEnabled) return sbRpc<{ depositId: string; code: string; qrToken: string; qrExpiresAt: string }>("refresh_deposit_qr", { p_deposit_id: id });
    return request<{ depositId: string; code: string; qrToken: string; qrExpiresAt: string }>(`/deposits/${id}/qr`, { method: "POST" });
  },
  cancelDeposit: async (id: string, reason: string) => {
    if (isSupabaseEnabled) {
      // shortcut: belum ada RPC cancel nasabah; fitur ini perlu RPC/policy tambahan.
      throw new Error("Pembatalan via mode Supabase belum tersedia. Hubungi admin/petugas.");
    }
    return request<ApiDeposit>(`/deposits/${id}/batal`, { method: "PATCH", body: { reason } });
  },
  /** Profil nasabah (read + update). */
  profile: async () => {
    if (isSupabaseEnabled) {
      const sb = getSupabase();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Sesi login tidak ditemukan.");
      const { data, error } = await sb.from("users").select("id,name,email,phone,role,status,referral_code,created_at").eq("auth_user_id", user.id).single();
      if (error || !data) throw new Error(error?.message ?? "Profil tidak ditemukan.");
      const row = data as SbProfileRow;
      return { id: row.id, name: row.name, email: row.email, phone: row.phone, createdAt: row.created_at } as NasabahProfile;
    }
    return request<NasabahProfile>("/auth/me");
  },
  updateProfile: async (data: { name?: string; email?: string; phone?: string }) => {
    if (isSupabaseEnabled) {
      const sb = getSupabase();
      const { data: { user } } = await sb.auth.getUser();
      if (!user) throw new Error("Sesi login tidak ditemukan.");
      const { error } = await sb.from("users").update({ name: data.name, phone: data.phone }).eq("auth_user_id", user.id);
      if (error) throw new Error(error.message);
      return nasabahApi.profile();
    }
    return request<NasabahProfile>("/auth/me", { method: "PATCH", body: data });
  },
};

