import { BadRequestException } from '@nestjs/common';
import { computeOfftakerSale, OfftakerService } from './offtaker.service';
import type { CreateOfftakerSaleDto } from './dto/create-offtaker-sale.dto';

const dto: CreateOfftakerSaleDto = {
  unitId: '11111111-1111-4111-8111-111111111111',
  categoryId: '22222222-2222-4222-8222-222222222222',
  offtakerName: 'Pabrik Kertas',
  weightKg: '12.500',
  sellPricePerKg: '4500.00',
  idempotencyKey: 'sale-key-001',
};

describe('computeOfftakerSale', () => {
  it('uses sell price times weight and Rp2.000/kg margin exactly', () => {
    const result = computeOfftakerSale('12.500', '4500.00');
    expect(result.totalRevenue.toFixed(2)).toBe('56250.00');
    expect(result.estimatedMargin.toFixed(2)).toBe('25000.00');
    expect(result.avgBuyPricePerKg.toFixed(2)).toBe('2500.00');
  });

  it('keeps Decimal precision for fractional kilograms', () => {
    const result = computeOfftakerSale('0.335', '3500.00');
    expect(result.totalRevenue.toFixed(2)).toBe('1172.50');
    expect(result.estimatedMargin.toFixed(2)).toBe('670.00');
  });
});

describe('OfftakerService.create', () => {
  function mockPrisma(overrides: Record<string, any> = {}) {
    const db: any = {
      offtakerSale: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 'sale-1',
          unitId: dto.unitId,
          categoryId: dto.categoryId,
          offtakerName: dto.offtakerName,
          idempotencyKey: dto.idempotencyKey,
          recordedBy: 'admin-1',
          weightKg: '12.500',
          sellPricePerKg: '4500.00',
          totalRevenue: '56250.00',
          avgBuyPricePerKg: '2500.00',
          estimatedMargin: '25000.00',
          soldAt: new Date(),
          isSimulated: true,
          notes: null,
        }),
      },
      sortingHubStock: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(async (callback: (tx: any) => unknown) => callback(db)),
      ...overrides,
    };
    return db;
  }

  it('returns the original sale for a repeated idempotency key', async () => {
    const existing = {
      id: 'sale-1',
      recordedBy: 'admin-1',
      idempotencyKey: dto.idempotencyKey,
      unitId: dto.unitId,
      categoryId: dto.categoryId,
      offtakerName: dto.offtakerName,
      weightKg: '12.500',
      sellPricePerKg: '4500.00',
      totalRevenue: '56250.00',
      avgBuyPricePerKg: '2500.00',
      estimatedMargin: '25000.00',
      soldAt: new Date(),
      isSimulated: true,
      notes: null,
    };
    const db = mockPrisma({
      offtakerSale: { findUnique: jest.fn().mockResolvedValue(existing) },
    });
    const service = new OfftakerService(db as any);

    const result = await service.create('admin-1', dto);

    expect(result.id).toBe('sale-1');
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.sortingHubStock.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a sale when sorting hub stock is insufficient', async () => {
    const db = mockPrisma({
      sortingHubStock: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    });
    const service = new OfftakerService(db as any);

    await expect(service.create('admin-1', dto)).rejects.toBeInstanceOf(BadRequestException);
    expect(db.offtakerSale.create).not.toHaveBeenCalled();
  });
});
