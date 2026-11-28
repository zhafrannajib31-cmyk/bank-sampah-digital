import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Decimal } from '@prisma/client-runtime-utils';
import { PrismaService } from '../../common/prisma.service';
import { CreateWithdrawalDto } from './dto/create-withdrawal.dto';

export const MIN_WITHDRAWAL = new Decimal('10000.00');
export const WELCOME_BONUS_AMOUNT = new Decimal('5000.00');
export const WELCOME_BONUS_QUOTA = 100;
export const REFERRAL_BONUS_AMOUNT = new Decimal('5000.00');

/** Kalkulasi saldo tersedia secara murni dengan Decimal agar mudah diuji unit test. */
export function computeAvailableSaldoFromTotals(
  txNetSum: Decimal,
  promoSum: Decimal,
  withdrawalSum: Decimal,
): Decimal {
  const saldo = txNetSum.plus(promoSum).minus(withdrawalSum);
  return saldo.isNegative() ? new Decimal('0.00') : saldo;
}

@Injectable()
export class WithdrawalService {
  constructor(private readonly prisma: PrismaService) {}

  async computeAvailableSaldo(
    db: Pick<PrismaService, 'transaction' | 'promoClaim' | 'withdrawal'>,
    userId: string,
  ): Promise<Decimal> {
    const [txAgg, promoAgg, wdAgg] = await Promise.all([
      db.transaction.aggregate({
        where: { customerId: userId, status: { in: ['active', 'corrected'] } },
        _sum: { netValue: true },
      }),
      db.promoClaim.aggregate({
        where: { userId },
        _sum: { amount: true },
      }),
      db.withdrawal.aggregate({
        where: { userId, status: { in: ['pending', 'processing', 'success'] } },
        _sum: { amount: true },
      }),
    ]);

    return computeAvailableSaldoFromTotals(
      txAgg._sum.netValue ?? new Decimal(0),
      promoAgg._sum.amount ?? new Decimal(0),
      wdAgg._sum.amount ?? new Decimal(0),
    );
  }

  async list(userId: string) {
    const [withdrawals, promos, welcomeCount, saldo, user] = await Promise.all([
      this.prisma.withdrawal.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.promoClaim.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.promoClaim.count({
        where: { promoType: 'welcome_bonus' },
      }),
      this.computeAvailableSaldo(this.prisma, userId),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { referralCode: true, referredById: true },
      }),
    ]);

    const welcomeClaimed = promos.some((p) => p.promoType === 'welcome_bonus');
    const referralClaimed = promos.some((p) => p.promoType === 'referral_bonus');

    return {
      saldo: saldo.toFixed(2),
      isSimulatedGateway: true,
      referralCode: user?.referralCode ?? null,
      promo: {
        welcomeClaimed,
        welcomeRemainingSlots: Math.max(0, WELCOME_BONUS_QUOTA - welcomeCount),
        welcomeBonusAmount: WELCOME_BONUS_AMOUNT.toFixed(2),
        referralClaimed,
      },
      promos: promos.map((p) => ({
        id: p.id,
        promoType: p.promoType,
        amount: p.amount.toFixed(2),
        referenceCode: p.referenceCode,
        isSimulated: p.isSimulated,
        createdAt: p.createdAt,
      })),
      withdrawals: withdrawals.map((w) => this.mapWithdrawal(w)),
    };
  }

  /** Pencairan saldo ke e-wallet/rekening (mode simulasi Payment Gateway, atomik + idempotent). */
  async create(userId: string, dto: CreateWithdrawalDto) {
    const amount = new Decimal(dto.amount);
    if (amount.lt(MIN_WITHDRAWAL)) {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Minimal pencairan saldo adalah Rp10.000.',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.withdrawal.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) {
        if (existing.userId !== userId) {
          throw new ConflictException({
            code: 'DUPLICATE',
            message: 'Kunci idempotensi sudah dipakai akun lain.',
          });
        }
        return existing;
      }

      const available = await this.computeAvailableSaldo(tx, userId);
      if (available.lt(amount)) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_BALANCE',
          message: `Saldo tidak mencukupi. Saldo tersedia Rp${available.toFixed(0)}.`,
        });
      }

      const providerRef = `SIM-PG-${randomBytes(5).toString('hex').toUpperCase()}`;
      const withdrawal = await tx.withdrawal.create({
        data: {
          userId,
          amount,
          channel: dto.channel,
          accountNumber: dto.accountNumber.trim(),
          accountName: dto.accountName.trim(),
          status: 'success',
          idempotencyKey: dto.idempotencyKey,
          providerRef,
          isSimulated: true,
          processedAt: new Date(),
        },
      });

      const nextSaldo = await this.computeAvailableSaldo(tx, userId);
      await tx.user.update({
        where: { id: userId },
        data: { saldo: nextSaldo },
      });

      await tx.notification.create({
        data: {
          userId,
          title: 'Pencairan Saldo Berhasil (Simulasi)',
          message: `Penarikan Rp${amount.toFixed(0)} ke ${dto.channel.toUpperCase()} (${dto.accountNumber}) berhasil diproses. Ref: ${providerRef}.`,
        },
      });

      return withdrawal;
    });

    return {
      ...this.mapWithdrawal(result),
      saldo: (await this.computeAvailableSaldo(this.prisma, userId)).toFixed(2),
    };
  }

  /** Klaim Bonus Saldo Awal Rp5.000 bagi 100 pendaftar pertama (sesuai BMC hal. 10–11). */
  async claimWelcomeBonus(userId: string) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.promoClaim.findFirst({
        where: { userId, promoType: 'welcome_bonus' },
      });
      if (existing) {
        throw new ConflictException({
          code: 'ALREADY_CLAIMED',
          message: 'Bonus Saldo Awal sudah pernah diklaim.',
        });
      }

      const claimedCount = await tx.promoClaim.count({
        where: { promoType: 'welcome_bonus' },
      });
      if (claimedCount >= WELCOME_BONUS_QUOTA) {
        throw new BadRequestException({
          code: 'QUOTA_EXCEEDED',
          message: 'Kuota promo 100 pendaftar pertama sudah habis.',
        });
      }

      await tx.promoClaim.create({
        data: {
          userId,
          promoType: 'welcome_bonus',
          amount: WELCOME_BONUS_AMOUNT,
          referenceCode: 'WELCOME_100',
          isSimulated: true,
        },
      });

      const nextSaldo = await this.computeAvailableSaldo(tx, userId);
      await tx.user.update({
        where: { id: userId },
        data: { saldo: nextSaldo },
      });
    });

    return this.list(userId);
  }

  /** Klaim bonus referral dari kode pengguna lain (simulasi program referral BMC). */
  async claimReferral(userId: string, referralCode: string) {
    const code = referralCode.trim().toUpperCase();
    const referrer = await this.prisma.user.findUnique({
      where: { referralCode: code },
      select: { id: true },
    });
    if (!referrer) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Kode referral tidak ditemukan.',
      });
    }
    if (referrer.id === userId) {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Tidak dapat menggunakan kode referral milik sendiri.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.promoClaim.findFirst({
        where: { userId, promoType: 'referral_bonus' },
      });
      if (existing) {
        throw new ConflictException({
          code: 'ALREADY_CLAIMED',
          message: 'Anda sudah pernah mengklaim bonus referral.',
        });
      }

      await tx.user.updateMany({
        where: { id: userId, referredById: null },
        data: { referredById: referrer.id },
      });

      await tx.promoClaim.create({
        data: {
          userId,
          promoType: 'referral_bonus',
          amount: REFERRAL_BONUS_AMOUNT,
          referenceCode: code,
          isSimulated: true,
        },
      });

      const nextSaldo = await this.computeAvailableSaldo(tx, userId);
      await tx.user.update({
        where: { id: userId },
        data: { saldo: nextSaldo },
      });
    });

    return this.list(userId);
  }

  private mapWithdrawal(w: any) {
    return {
      id: w.id,
      amount: new Decimal(w.amount).toFixed(2),
      channel: w.channel,
      accountNumber: w.accountNumber,
      accountName: w.accountName,
      status: w.status,
      providerRef: w.providerRef,
      isSimulated: w.isSimulated,
      processedAt: w.processedAt,
      createdAt: w.createdAt,
    };
  }
}
