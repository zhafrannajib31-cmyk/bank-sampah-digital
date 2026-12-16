import { request } from "@/lib/api";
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

const num = (value: string | null): number | null => (value === null ? null : Number(value));

/** Jam operasional pertama sebagai ringkasan kartu: "08.00 – 15.00". */
function shortHours(hours: Record<string, string> | null): string {
  const first = hours ? Object.values(hours)[0] : undefined;
  return first ? first.replace(/:/g, ".").replace("-", " – ").replace(/\s+/g, " ").trim() : "Jam menyusul";
}

export function toUnit(unit: ApiUnit, categoryIds: string[]): BankUnit {
  return {
    id: unit.id,
    name: unit.name,
    address: unit.address,
    hours: unit.operatingHours
      ? Object.entries(unit.operatingHours)
          .map(([day, range]) => `${day} ${range}`)
          .join(" · ")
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
  const body = new FormData();
  body.append("file", file);
  return request<{ url: string }>("/deposits/upload-photo", { method: "POST", body });
}

export const nasabahApi = {
  uploadDepositPhoto,
  units: (query: UnitQuery = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams();
    const search = query.search?.trim();
    if (search) params.set("search", search);
    if (query.publicationStatus) params.set("publicationStatus", query.publicationStatus);
    if (query.serviceStatus) params.set("serviceStatus", query.serviceStatus);
    const suffix = params.toString();
    return request<ApiUnit[]>(`/units${suffix ? `?${suffix}` : ""}`, { signal });
  },
  categories: () => request<ApiCategory[]>("/waste-categories"),
  prices: () => request<ApiPrice[]>("/waste-prices"),
  deposits: () => request<ApiDeposit[]>("/deposits"),
  transactions: () => request<ApiTransaction[]>("/transactions"),
  withdrawals: () => request<ApiWithdrawalSummary>("/withdrawals"),
  /** idempotencyKey dikirim di body (kontrak DTO) dan header (client API). */
  createWithdrawal: (input: WithdrawalInput) =>
    request<ApiWithdrawal & { saldo: string }>("/withdrawals", {
      method: "POST",
      body: input,
      idempotencyKey: input.idempotencyKey,
    }),
  claimWelcomeBonus: () =>
    request<ApiWithdrawalSummary>("/withdrawals/promo/welcome", { method: "POST" }),
  claimReferral: (referralCode: string) =>
    request<ApiWithdrawalSummary>("/withdrawals/promo/referral", {
      method: "POST",
      body: { referralCode },
    }),
  createDeposit: (draft: DepositDraft, idempotencyKey?: string) =>
    request<ApiDeposit>("/deposits", {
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
        items: draft.items.map((item) => ({
          categoryId: item.categoryId,
          estimatedWeight: String(item.estimatedWeight),
        })),
      },
      idempotencyKey,
    }),
  tracking: (id: string) => request<ApiTrackingResponse>(`/deposits/${id}/tracking`),
  refreshQr: (id: string) =>
    request<{ depositId: string; code: string; qrToken: string; qrExpiresAt: string }>(
      `/deposits/${id}/qr`,
      { method: "POST" },
    ),
  cancelDeposit: (id: string, reason: string) =>
    request<ApiDeposit>(`/deposits/${id}/batal`, { method: "PATCH", body: { reason } }),
  /** Profil nasabah (read + update). */
  profile: () => request<NasabahProfile>("/auth/me"),
  updateProfile: (data: { name?: string; email?: string; phone?: string }) =>
    request<NasabahProfile>("/auth/me", {
      method: "PATCH",
      body: data,
    }),
};
