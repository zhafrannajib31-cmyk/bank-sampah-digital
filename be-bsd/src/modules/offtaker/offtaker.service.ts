import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Decimal } from '@prisma/client-runtime-utils';
import { PrismaService } from '../../common/prisma.service';
import { CreateOfftakerSaleDto } from './dto/create-offtaker-sale.dto';

/** Margin jual ke off-taker sesuai BMC: Rp2.000 per kg. */
export const OFFTAKER_MARGIN_PER_KG = new Decimal('2000.00');

/** Semua angka uang dihitung dengan Decimal di server, bukan di klien. */
export function computeOfftakerSale(weightKg: string, sellPricePerKg: string) {
  const weight = new Decimal(weightKg);
  const price = new Decimal(sellPricePerKg);
  return {
    totalRevenue: weight.times(price),
    estimatedMargin: weight.times(OFFTAKER_MARGIN_PER_KG),
    avgBuyPricePerKg: price.minus(OFFTAKER_MARGIN_PER_KG),
  };
}

@Injectable()
export class OfftakerService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateOfftakerSaleDto) {
    const existing = await this.prisma.offtakerSale.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
    });
    if (existing) {
      if (existing.recordedBy !== userId) {
        throw new ConflictException({
          code: 'DUPLICATE',
          message: 'Kunci idempotensi sudah dipakai admin lain.',
        });
      }
      return this.map(existing);
    }

    const weight = new Decimal(dto.weightKg);
    if (weight.lte(0)) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: 'Berat jual harus positif.' });
    }
    const figures = computeOfftakerSale(dto.weightKg, dto.sellPricePerKg);

    return this.prisma.$transaction(async (tx) => {
      const duplicate = await tx.offtakerSale.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (duplicate) {
        if (duplicate.recordedBy !== userId) {
          throw new ConflictException({
            code: 'DUPLICATE',
            message: 'Kunci idempotensi sudah dipakai admin lain.',
          });
        }
        return this.map(duplicate);
      }

      // Kurangi stok bersyarat: dua penjualan paralel tidak boleh memakai stok yang sama.
      const stock = await tx.sortingHubStock.updateMany({
        where: {
          unitId: dto.unitId,
          categoryId: dto.categoryId,
          availableWeight: { gte: weight },
        },
        data: { availableWeight: { decrement: weight } },
      });
      if (stock.count === 0) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_STOCK',
          message: 'Stok sorting hub tidak mencukupi untuk penjualan ini.',
        });
      }

      const sale = await tx.offtakerSale.create({
        data: {
          unitId: dto.unitId,
          categoryId: dto.categoryId,
          offtakerName: dto.offtakerName.trim(),
          weightKg: weight,
          sellPricePerKg: new Decimal(dto.sellPricePerKg),
          totalRevenue: figures.totalRevenue,
          avgBuyPricePerKg: figures.avgBuyPricePerKg,
          estimatedMargin: figures.estimatedMargin,
          soldAt: new Date(),
          recordedBy: userId,
          idempotencyKey: dto.idempotencyKey,
          isSimulated: dto.isSimulated ?? true,
          notes: dto.notes?.trim() || null,
        },
      });
      return this.map(sale);
    });
  }

  async list(unitId?: string) {
    const sales = await this.prisma.offtakerSale.findMany({
      where: unitId ? { unitId } : undefined,
      include: {
        unit: { select: { name: true } },
        category: { select: { name: true } },
      },
      orderBy: { soldAt: 'desc' },
      take: 50,
    });
    return sales.map((sale) => ({
      ...this.map(sale),
      unitName: sale.unit.name,
      categoryName: sale.category.name,
    }));
  }

  private map(sale: any) {
    return {
      id: sale.id,
      unitId: sale.unitId,
      categoryId: sale.categoryId,
      offtakerName: sale.offtakerName,
      weightKg: new Decimal(sale.weightKg).toFixed(3),
      sellPricePerKg: new Decimal(sale.sellPricePerKg).toFixed(2),
      totalRevenue: new Decimal(sale.totalRevenue).toFixed(2),
      avgBuyPricePerKg: sale.avgBuyPricePerKg ? new Decimal(sale.avgBuyPricePerKg).toFixed(2) : null,
      estimatedMargin: sale.estimatedMargin ? new Decimal(sale.estimatedMargin).toFixed(2) : null,
      soldAt: sale.soldAt,
      isSimulated: sale.isSimulated,
      notes: sale.notes,
      idempotencyKey: sale.idempotencyKey,
    };
  }
}
