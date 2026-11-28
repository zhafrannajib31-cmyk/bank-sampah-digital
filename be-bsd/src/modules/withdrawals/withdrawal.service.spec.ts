import { Decimal } from '@prisma/client-runtime-utils';
import { computeAvailableSaldoFromTotals } from './withdrawal.service';

describe('Withdrawal saldo calculation', () => {
  it('adds net transaction value and promo claims, minus withdrawals', () => {
    const available = computeAvailableSaldoFromTotals(
      new Decimal('22500.00'),
      new Decimal('5000.00'),
      new Decimal('10000.00'),
    );
    expect(available.toFixed(2)).toBe('17500.00');
  });

  it('never returns negative saldo', () => {
    const available = computeAvailableSaldoFromTotals(
      new Decimal('5000.00'),
      new Decimal('0.00'),
      new Decimal('10000.00'),
    );
    expect(available.toFixed(2)).toBe('0.00');
  });
});
