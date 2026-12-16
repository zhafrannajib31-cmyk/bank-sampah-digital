import {
  calculateNetValue,
  calculatePickupFee,
  depositTotals,
  haversineKm,
  lineTotalOf,
  MAX_PICKUP_RADIUS_KM,
  MIN_PICKUP_WEIGHT_KG,
  totalEstimatedWeight,
} from './deposit-totals';
import { Decimal } from '@prisma/client-runtime-utils';

describe('depositTotals', () => {
  it('multiplies actual weight by price snapshot exactly, without float drift', () => {
    expect(lineTotalOf({ actualWeight: '0.1', unitPriceSnapshot: '0.2' }).toString()).toBe('0.02');
    expect(lineTotalOf({ actualWeight: '2.250', unitPriceSnapshot: '4000.00' }).toFixed(2)).toBe('9000.00');
  });

  it('sums every line and every weight', () => {
    const totals = depositTotals([
      { actualWeight: '2.250', unitPriceSnapshot: '4000.00' },
      { actualWeight: '1.500', unitPriceSnapshot: '8000.00' },
      { actualWeight: '0.335', unitPriceSnapshot: '3500.00' },
    ]);

    expect(totals.totalWeight.toFixed(3)).toBe('4.085');
    expect(totals.totalValue.toFixed(2)).toBe('22172.50');
  });

  it('treats missing weight or price as zero', () => {
    const totals = depositTotals([{ actualWeight: null, unitPriceSnapshot: null }]);

    expect(totals.totalWeight.toFixed(3)).toBe('0.000');
    expect(totals.totalValue.toFixed(2)).toBe('0.00');
  });

  it('computes pickup fee on server within Rp0 (dropoff) or Rp5.000-Rp10.000 (pickup)', () => {
    expect(calculatePickupFee('dropoff', 2.0).toFixed(2)).toBe('0.00');
    expect(calculatePickupFee('pickup', null).toFixed(2)).toBe('7500.00');
    expect(calculatePickupFee('pickup', 1.0).toFixed(2)).toBe('5000.00');
    expect(calculatePickupFee('pickup', 2.5).toFixed(2)).toBe('7500.00');
    expect(calculatePickupFee('pickup', 5.0).toFixed(2)).toBe('10000.00');
  });

  it('calculates net value after pickup fee without going negative', () => {
    expect(calculateNetValue(new Decimal('15000.00'), new Decimal('7500.00')).toFixed(2)).toBe('7500.00');
    expect(calculateNetValue(new Decimal('3000.00'), new Decimal('7500.00')).toFixed(2)).toBe('0.00');
  });

  it('validates PRD pickup rules: min 5 kg and radius <= 3 km', () => {
    expect(MIN_PICKUP_WEIGHT_KG.toFixed()).toBe('5');
    expect(MAX_PICKUP_RADIUS_KM).toBe(3);
    expect(totalEstimatedWeight([{ estimatedWeight: '2' }, { estimatedWeight: '3' }]).toFixed(2)).toBe('5.00');
    expect(totalEstimatedWeight([{ estimatedWeight: '2.5' }, { estimatedWeight: '2.4' }]).lt(MIN_PICKUP_WEIGHT_KG)).toBe(true);
    const km = haversineKm(-6.89812, 107.64352, -6.8954, 107.6389);
    expect(km).toBeLessThanOrEqual(MAX_PICKUP_RADIUS_KM);
  });

  it('calculates haversine distance near Cikutra', () => {
    const km = haversineKm(-6.89812, 107.64352, -6.8954, 107.6389);
    expect(km).toBeGreaterThan(0.4);
    expect(km).toBeLessThan(1.0);
  });
});
