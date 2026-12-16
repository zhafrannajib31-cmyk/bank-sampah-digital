export type DepositStatus = "menunggu" | "diproses" | "selesai" | "dibatalkan";
export type DepositMethod = "dropoff" | "pickup";
export type PickupStatus =
  | "menunggu_kurir"
  | "menuju_lokasi"
  | "tiba_di_lokasi"
  | "selesai_jemput";

export interface BankUnit {
  id: string;
  name: string;
  address: string;
  hours: string;
  /** Ringkas untuk kartu daftar, mis. 08.00 – 16.00 atau Buka lagi besok 08.00. */
  shortHours: string;
  phone: string;
  /** Tidak diisi selama izin lokasi/koordinat belum tersedia (BSD-46). */
  distanceKm?: number;
  isOpen: boolean;
  categoryIds: string[];
}

export interface WasteCategory {
  id: string;
  name: string;
  /** null = harga mengikuti jenis, ditentukan petugas (mis. Elektronik). */
  pricePerKg: number | null;
  note: string;
}

export interface DepositDraftItem {
  categoryId: string;
  estimatedWeight: number;
}

export interface DepositDraft {
  unitId: string;
  items: DepositDraftItem[];
  depositMethod?: DepositMethod;
  pickupAddress?: string;
  pickupLatitude?: string;
  pickupLongitude?: string;
  pickupNotes?: string;
  scheduledPickupAt?: string;
  notes?: string;
  /** Konfirmasi sampah anorganik kering (wajib sebelum kirim, PRD FR-08). */
  dryWasteConfirmed?: boolean;
  /** URL foto bukti sampah (opsional; upload menyusul). */
  wastePhotoUrl?: string;
}

export interface DepositItem {
  id: string;
  categoryId: string;
  categoryName: string;
  estimatedWeight: number;
  estimatedValue: number;
  actualWeight?: number;
  pricePerKg?: number;
  unitPriceSnapshot?: number;
  finalValue?: number;
}

export interface DepositEvent {
  id: string;
  at: string;
  title: string;
  description?: string;
}

export interface PickupTrackingPoint {
  id: string;
  status: PickupStatus;
  latitude?: string | null;
  longitude?: string | null;
  etaMinutes?: number | null;
  note?: string | null;
  isSimulated: boolean;
  createdAt: string;
}

export interface Deposit {
  id: string;
  code: string;
  unitId: string;
  unitName: string;
  unitAddress: string;
  status: DepositStatus;
  submittedAt: string;
  estimatedTotal: number;
  estimatedNetTotal?: number;
  finalTotal?: number;
  finalNetTotal?: number;
  pickupFee?: number;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  completedAt?: string;
  /** Hanya dipakai sisi petugas: nama nasabah pengaju. */
  customerName?: string;
  customerPhone?: string;
  /** Catatan dari nasabah untuk petugas. */
  customerNote?: string;
  /** Metode setor; default antar sendiri ("antar"). */
  method?: "antar" | "pickup";
  pickupStatus?: PickupStatus | null;
  pickupAddress?: string;
  pickupLatitude?: string | null;
  pickupLongitude?: string | null;
  pickupNotes?: string;
  scheduledPickupAt?: string;
  courierName?: string;
  courierPhone?: string;
  qrToken?: string | null;
  qrExpiresAt?: string | null;
  officerName?: string;
  items: DepositItem[];
  events: DepositEvent[];
  trackings?: PickupTrackingPoint[];
}

export interface NasabahProfile {
  id: string;
  name: string;
  phone: string;
  email: string;
  address?: string;
  memberSince?: string;
  createdAt: string;
}
