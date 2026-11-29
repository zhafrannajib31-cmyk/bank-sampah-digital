import { ConflictException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { ValidationError } from 'class-validator';
import { UnitAccessService } from '../src/common/services/unit-access.service';
import { CreateWithdrawalDto } from '../src/modules/withdrawals/dto/create-withdrawal.dto';
import { WithdrawalService } from '../src/modules/withdrawals/withdrawal.service';
import { CorrectTransactionDto } from '../src/modules/transactions/dto/transaction-action.dto';

describe('Keamanan dasar transaksi (BSD-87)', () => {
  describe('pemisahan data di server', () => {
    it('petugas hanya boleh mengakses unit tempatnya ditugaskan aktif', async () => {
      const prisma = { unitStaff: { findUnique: jest.fn() } };
      const service = new UnitAccessService(prisma as any);

      prisma.unitStaff.findUnique.mockResolvedValue({ status: 'active' });
      await expect(service.assertStaffOfUnit('petugas-1', 'unit-1')).resolves.toBeUndefined();
      expect(prisma.unitStaff.findUnique).toHaveBeenCalledWith({
        where: { userId_unitId: { userId: 'petugas-1', unitId: 'unit-1' } },
      });

      prisma.unitStaff.findUnique.mockResolvedValue(null);
      await expect(service.assertStaffOfUnit('petugas-1', 'unit-2')).rejects.toBeInstanceOf(ForbiddenException);

      prisma.unitStaff.findUnique.mockResolvedValue({ status: 'inactive' });
      await expect(service.assertStaffOfUnit('petugas-1', 'unit-1')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('nasabah tidak boleh mengakses pengajuan atau transaksi milik pengguna lain', async () => {
      const prisma = {
        deposit: { findUnique: jest.fn().mockResolvedValue({ customerId: 'cust-1' }) },
        transaction: { findUnique: jest.fn().mockResolvedValue({ customerId: 'cust-1' }) },
      };
      const service = new UnitAccessService(prisma as any);

      await expect(service.assertDepositOwner('dep-1', 'cust-2')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.assertTransactionOwner('tx-1', 'cust-2')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.assertDepositOwner('dep-1', 'cust-1')).resolves.toBeUndefined();
      await expect(service.assertTransactionOwner('tx-1', 'cust-1')).resolves.toBeUndefined();
    });
  });

  it('kunci idempotensi penarikan milik nasabah lain ditolak tanpa menulis', async () => {
    const prisma: any = {
      withdrawal: {
        findUnique: jest.fn().mockResolvedValue({ id: 'wd-1', userId: 'cust-2' }),
        create: jest.fn(),
        aggregate: jest.fn(),
      },
      transaction: { aggregate: jest.fn() },
      promoClaim: { aggregate: jest.fn() },
      user: { update: jest.fn() },
      notification: { create: jest.fn() },
      $transaction: jest.fn(async (callback: (tx: any) => unknown) => callback(prisma)),
    };
    const service = new WithdrawalService(prisma as any);

    await expect(service.create('cust-1', {
      amount: '10000',
      channel: 'gopay',
      accountNumber: '081234567890',
      accountName: 'Nasabah Satu',
      idempotencyKey: 'key-pakai-orang-lain',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.withdrawal.create).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  describe('input berbahaya ditolak saat validasi', () => {
    const valid = {
      amount: '10000',
      channel: 'gopay',
      accountNumber: '081234567890',
      accountName: 'Nasabah Satu',
      idempotencyKey: 'key-valid-12345',
    };

    it('nominal penarikan harus angka, bukan injeksi atau nilai negatif', async () => {
      for (const amount of ['100; DROP TABLE users', '-100', '1e9', '100.123']) {
        const errors = await validate(plainToInstance(CreateWithdrawalDto, { ...valid, amount }));
        expect(errors.map((error) => error.property)).toContain('amount');
      }

      await expect(validate(plainToInstance(CreateWithdrawalDto, valid))).resolves.toHaveLength(0);
    });

    it('kanal, akun, dan kunci idempotensi tidak menerima nilai sembarangan', async () => {
      const cases = [
        { ...valid, channel: 'paypal' },
        { ...valid, accountNumber: { $ne: null } as unknown as string },
        { ...valid, idempotencyKey: 'x' },
      ];
      for (const payload of cases) {
        const errors = await validate(plainToInstance(CreateWithdrawalDto, payload));
        expect(errors.length).toBeGreaterThan(0);
      }
    });

    it('koreksi menolak itemId bukan UUID dan berat di bawah nol', async () => {
      const errors = await validate(plainToInstance(CorrectTransactionDto, {
        reason: 'Berat ditimbang ulang',
        items: [{ itemId: "' OR 1=1 --", actualWeight: '-2.000' }],
      }));

      const properties = (items: ValidationError[]): string[] =>
        items.flatMap((error) => [error.property, ...properties(error.children ?? [])]);
      expect(properties(errors)).toEqual(expect.arrayContaining(['itemId', 'actualWeight']));
    });
  });
});
