import { Decimal } from '@prisma/client-runtime-utils';

export type WeighedItem = { actualWeight: unknown; unitPriceSnapshot: unknown };

export const PICKUP_FEE_MIN = new Decimal('5000.00');
export const PICKUP_FEE_DEFAULT = new Decimal('7500.00');
export const PICKUP_FEE_MAX = new Decimal('10000.00');
export const MIN_PICKUP_WEIGHT_KG = new Decimal('5');
export const MAX_PICKUP_RADIUS_KM = 3;

/** Nilai per item = berat aktual x snapshot harga, dihitung Decimal (FR-12). */
export function lineTotalOf(item: WeighedItem): Decimal {
  const weight = new Decimal(item.actualWeight?.toString() ?? '0');
  const price = new Decimal(item.unitPriceSnapshot?.toString() ?? '0');
  return weight.times(price);
}

/** Total = jumlah semua nilai item; tanpa float (TC-04). */
export function depositTotals(items: WeighedItem[]) {
  return items.reduce(
    (acc, item) => ({
      totalWeight: acc.totalWeight.plus(new Decimal(item.actualWeight?.toString() ?? '0')),
      totalValue: acc.totalValue.plus(lineTotalOf(item)),
    }),
    { totalWeight: new Decimal(0), totalValue: new Decimal(0) },
  );
}

/** Jarak garis lurus (Haversine) dalam km untuk estimasi ongkos jemput di server. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Ongkos penjemputan dihitung di server (Rp0 untuk dropoff; Rp5.000–Rp10.000 untuk pickup).
 * Nilai ditentukan dari jarak unit–lokasi jemput (atau tarif default Rp7.500 bila koordinat belum lengkap).
 */
export function calculatePickupFee(
  method: 'dropoff' | 'pickup',
  distanceKm?: number | null,
): Decimal {
  if (method !== 'pickup') return new Decimal('0.00');
  if (distanceKm === undefined || distanceKm === null || !Number.isFinite(distanceKm)) {
    return PICKUP_FEE_DEFAULT;
  }
  if (distanceKm <= 1.5) return PICKUP_FEE_MIN;
  if (distanceKm <= 3.5) return PICKUP_FEE_DEFAULT;
  return PICKUP_FEE_MAX;
}

/** Nilai bersih yang masuk ke saldo nasabah setelah dipotong pickup fee (tidak boleh negatif). */
export function calculateNetValue(totalValue: Decimal, pickupFee: Decimal): Decimal {
  const net = totalValue.minus(pickupFee);
  return net.isNegative() ? new Decimal('0.00') : net;
}

/** Total estimasi berat dari item pengajuan (kg). */
export function totalEstimatedWeight(items: { estimatedWeight: unknown }[]): Decimal {
  return items.reduce(
    (sum, item) => sum.plus(new Decimal(item.estimatedWeight?.toString() ?? '0')),
    new Decimal(0),
  );
}
