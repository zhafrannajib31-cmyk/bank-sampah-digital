import { Injectable } from '@nestjs/common';
import { Decimal } from '@prisma/client-runtime-utils';
import { PrismaService } from '../../common/prisma.service';
import { UnitAccessService } from '../../common/services/unit-access.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitAccess: UnitAccessService,
  ) {}

  /**
   * Ringkasan dashboard untuk petugas: jumlah pengajuan dan transaksi harian
   * untuk unit yang ditugaskan.
   * Endpoint: GET /reports/petugas/:unitId
   */
  async getDailySummary(unitId: string, userId: string, limit = 7) {
    // Unit membership check
    await this.unitAccess.assertStaffOfUnit(userId, unitId);

    const today = new Date();
    const days = [];

    // Build last {limit} days
    for (let i = limit - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      days.push(d);
    }

    // Fetch deposits and transactions for the unit
    const deposits = await this.prisma.deposit.findMany({
      where: { unitId },
      select: {
        submittedAt: true,
      },
    });

    const transactions = await this.prisma.transaction.findMany({
      where: { unitId },
      select: {
        createdAt: true,
      },
    });

    // Count per day
    const depositCounts = new Map<string, number>();
    const transactionCounts = new Map<string, number>();

    // Deposits
    for (const d of deposits) {
      const date = new Date(d.submittedAt).toISOString().split('T')[0];
      depositCounts.set(date, (depositCounts.get(date) ?? 0) + 1);
    }

    // Transactions
    for (const t of transactions) {
      const date = new Date(t.createdAt).toISOString().split('T')[0];
      transactionCounts.set(date, (transactionCounts.get(date) ?? 0) + 1);
    }

    // Build summary
    const summary = days.map((d) => {
      const dateStr = d.toISOString().split('T')[0];
      return {
        date: dateStr,
        depositCount: depositCounts.get(dateStr) ?? 0,
        transactionCount: transactionCounts.get(dateStr) ?? 0,
      };
    });

    // Total for period
    const totalDeposits = summary.reduce((s, r) => s + r.depositCount, 0);
    const totalTransactions = summary.reduce((s, r) => s + r.transactionCount, 0);

    return {
      unitId,
      period: {
        start: days[days.length - 1].toISOString().split('T')[0],
        end: days[0].toISOString().split('T')[0],
      },
      data: summary,
      totals: {
        deposits: totalDeposits,
        transactions: totalTransactions,
      },
    };
  }

  /** Stok sorting hub per unit dan kategori (BSD-116). Diakses hanya oleh admin lewat controller. */
  async getStockSummary() {
    const stocks = await this.prisma.sortingHubStock.findMany({
      include: {
        unit: { select: { name: true } },
        category: { select: { name: true } },
      },
      orderBy: [{ unitId: 'asc' }, { categoryId: 'asc' }],
    });
    const totalWeight = stocks.reduce(
      (sum, stock) => sum.plus(new Decimal(stock.availableWeight.toString())),
      new Decimal(0),
    );
    return {
      isSimulated: true,
      totalWeight: totalWeight.toFixed(3),
      items: stocks.map((stock) => ({
        unitId: stock.unitId,
        unitName: stock.unit.name,
        categoryId: stock.categoryId,
        categoryName: stock.category.name,
        availableWeight: new Decimal(stock.availableWeight.toString()).toFixed(3),
        updatedAt: stock.updatedAt,
      })),
    };
  }

  /** Tren jenis sampah dari berat aktual transaksi selesai beberapa hari terakhir. */
  async getCategoryTrends(days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const items = await this.prisma.depositItem.findMany({
      where: { deposit: { status: 'selesai', completedAt: { gte: since } } },
      select: {
        actualWeight: true,
        categoryId: true,
        category: { select: { name: true } },
        deposit: { select: { completedAt: true } },
      },
    });

    const byCategory = new Map<string, { categoryId: string; name: string; totalKg: Decimal; count: number; months: Record<string, Decimal> }>();
    for (const item of items) {
      const weight = new Decimal(item.actualWeight?.toString() ?? '0');
      const entry = byCategory.get(item.categoryId) ?? {
        categoryId: item.categoryId,
        name: item.category.name,
        totalKg: new Decimal(0),
        count: 0,
        months: {},
      };
      entry.totalKg = entry.totalKg.plus(weight);
      entry.count += 1;
      const month = item.deposit.completedAt?.toISOString().slice(0, 7) ?? 'unknown';
      entry.months[month] = (entry.months[month] ?? new Decimal(0)).plus(weight);
      byCategory.set(item.categoryId, entry);
    }

    return {
      isSimulated: true,
      period: { start: since.toISOString().slice(0, 10), end: new Date().toISOString().slice(0, 10) },
      items: [...byCategory.values()].map((entry) => ({
        ...entry,
        totalKg: entry.totalKg.toFixed(3),
        months: Object.fromEntries(
          Object.entries(entry.months).map(([month, weight]) => [month, weight.toFixed(3)]),
        ),
      })),
    };
  }

  /**
   * Laba-rugi pengelola = fee jemput + margin jual off-taker - promo.
   * revenue penjualan tidak dijumlahkan lagi karena keuntungannya sudah ada di margin.
   */
  async getProfitSummary() {
    const [sales, fees, promos] = await Promise.all([
      this.prisma.offtakerSale.aggregate({ _sum: { totalRevenue: true, estimatedMargin: true } }),
      this.prisma.transaction.aggregate({
        where: { status: { in: ['active', 'corrected'] } },
        _sum: { pickupFee: true },
      }),
      this.prisma.promoClaim.aggregate({ _sum: { amount: true } }),
    ]);

    const revenue = new Decimal(sales._sum.totalRevenue?.toString() ?? '0');
    const margin = new Decimal(sales._sum.estimatedMargin?.toString() ?? '0');
    const pickupFeeIncome = new Decimal(fees._sum.pickupFee?.toString() ?? '0');
    const promoCost = new Decimal(promos._sum.amount?.toString() ?? '0');

    return {
      isSimulated: true,
      formula: 'pickup fee + margin off-taker - promo',
      revenue: revenue.toFixed(2),
      margin: margin.toFixed(2),
      pickupFeeIncome: pickupFeeIncome.toFixed(2),
      promoCost: promoCost.toFixed(2),
      net: pickupFeeIncome.plus(margin).minus(promoCost).toFixed(2),
    };
  }
}
