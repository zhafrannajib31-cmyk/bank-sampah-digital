import { Injectable, NotFoundException, ForbiddenException, ConflictException, BadRequestException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../common/prisma.service';
import { CreateDepositDto } from './dto/create-deposit.dto';
import { UpdateWeightDto } from './dto/update-weight.dto';
import { UpdatePickupTrackingDto } from './dto/pickup-tracking.dto';
import { Decimal } from '@prisma/client-runtime-utils';
import { UnitAccessService } from '../../common/services/unit-access.service';
import { WastePriceService } from '../waste-prices/waste-prices.service';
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

@Injectable()
export class DepositService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitAccess: UnitAccessService,
    private readonly prices: WastePriceService,
  ) {}

  private generateQrToken(): string {
    return `BSDQR-${randomBytes(8).toString('hex').toUpperCase()}`;
  }

  async create(dto: CreateDepositDto, customerId: string) {
    const unit = await this.prisma.bankSampahUnit.findUnique({
      where: { id: dto.unitId },
    });
    if (!unit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Unit tidak ditemukan.' });
    }
    if (unit.publicationStatus !== 'published') {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Unit ini tidak tersedia.' });
    }

    const depositMethod = dto.depositMethod ?? 'dropoff';
    if (depositMethod === 'pickup' && !dto.pickupAddress?.trim()) {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Alamat penjemputan wajib diisi untuk metode Jemput di Lokasi.',
      });
    }

    if (depositMethod === 'pickup') {
      const estimatedTotalKg = totalEstimatedWeight(dto.items);
      if (estimatedTotalKg.lt(MIN_PICKUP_WEIGHT_KG)) {
        throw new BadRequestException({
          code: 'BAD_REQUEST',
          message: `Layanan Jemput di Lokasi minimal ${MIN_PICKUP_WEIGHT_KG.toFixed()} kg. Total estimasi Anda ${estimatedTotalKg.toFixed(2).replace('.', ',')} kg. Gunakan Antar Sendiri (Drop-Off) atau gabungkan setoran hingga mencapai 5 kg.`,
        });
      }
    }

    const distanceKm =
      depositMethod === 'pickup' &&
      unit.latitude !== null &&
      unit.longitude !== null &&
      dto.pickupLatitude &&
      dto.pickupLongitude
        ? haversineKm(
            Number(unit.latitude),
            Number(unit.longitude),
            Number(dto.pickupLatitude),
            Number(dto.pickupLongitude),
          )
        : null;
    if (depositMethod === 'pickup' && distanceKm !== null && distanceKm > MAX_PICKUP_RADIUS_KM) {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: `Lokasi penjemputan di luar radius layanan ${MAX_PICKUP_RADIUS_KM} km dari unit (jarak ~${distanceKm.toFixed(1).replace('.', ',')} km). Pilih unit terdekat atau gunakan Antar Sendiri (Drop-Off).`,
      });
    }
    const pickupFee = calculatePickupFee(depositMethod, distanceKm);
    const qrToken = this.generateQrToken();
    const qrExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const deposit = await this.prisma.$transaction(async (tx) => {
      const created = await tx.deposit.create({
        data: {
          customerId,
          unitId: dto.unitId,
          depositMethod,
          status: 'menunggu',
          pickupStatus: depositMethod === 'pickup' ? 'menunggu_kurir' : null,
          pickupAddress: depositMethod === 'pickup' ? dto.pickupAddress?.trim() : null,
          pickupLatitude:
            depositMethod === 'pickup' && dto.pickupLatitude
              ? new Decimal(dto.pickupLatitude)
              : null,
          pickupLongitude:
            depositMethod === 'pickup' && dto.pickupLongitude
              ? new Decimal(dto.pickupLongitude)
              : null,
          pickupNotes: dto.pickupNotes?.trim() || null,
          scheduledPickupAt:
            depositMethod === 'pickup' && dto.scheduledPickupAt
              ? new Date(dto.scheduledPickupAt)
              : null,
          pickupFee,
          dryWasteConfirmed: dto.dryWasteConfirmed === true,
          wastePhotoUrl: dto.wastePhotoUrl?.trim() || null,
          qrToken,
          qrExpiresAt,
          notes: dto.notes?.trim() || null,
          submittedAt: new Date(),
          items: {
            create: dto.items.map((item) => ({
              categoryId: item.categoryId,
              estimatedWeight: item.estimatedWeight,
              inspectionStatus: 'pending',
            })),
          },
        },
        include: {
          items: { include: { category: { select: { name: true, description: true } } } },
          unit: { select: { id: true, name: true, address: true } },
          courier: { select: { id: true, name: true, phone: true } },
        },
      });

      if (depositMethod === 'pickup') {
        await tx.pickupTracking.create({
          data: {
            depositId: created.id,
            status: 'menunggu_kurir',
            latitude: unit.latitude,
            longitude: unit.longitude,
            etaMinutes: 25,
            note: 'Permintaan penjemputan diterima, menunggu penugasan kurir unit (simulasi).',
            isSimulated: true,
          },
        });
      }

      return created;
    });

    return this.withEstimate(deposit);
  }

  /** Daftar pengajuan milik nasabah (terbaru dulu) untuk layar riwayat/beranda. */
  async listDeposits(customerId: string) {
    const deposits = await this.prisma.deposit.findMany({
      where: { customerId },
      orderBy: { submittedAt: 'desc' },
      include: {
        items: { include: { category: { select: { name: true, description: true } } } },
        unit: { select: { id: true, name: true, address: true } },
        courier: { select: { id: true, name: true, phone: true } },
      },
    });
    return Promise.all(deposits.map(deposit => this.withEstimate(deposit)));
  }

  /**
   * Daftar pengajuan untuk petugas: hanya unit tempat ia bertugas aktif (FR-09, TC-03).
   * Tanpa penugasan aktif → daftar kosong, bukan seluruh data.
   */
  async listUnitDeposits(petugasId: string, status?: string) {
    const statuses = ['menunggu', 'diproses', 'selesai', 'dibatalkan'];
    if (status && !statuses.includes(status)) {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Status pengajuan tidak dikenal.',
      });
    }

    const staff = await this.prisma.unitStaff.findMany({
      where: { userId: petugasId, status: 'active' },
      select: { unitId: true },
    });
    if (staff.length === 0) return [];

    const deposits = await this.prisma.deposit.findMany({
      where: {
        unitId: { in: staff.map((row) => row.unitId) },
        ...(status ? { status: status as 'menunggu' } : {}),
      },
      orderBy: { submittedAt: 'desc' },
      include: {
        items: { include: { category: { select: { name: true, description: true } } } },
        unit: { select: { id: true, name: true, address: true } },
        customer: { select: { id: true, name: true, phone: true } },
        courier: { select: { id: true, name: true, phone: true } },
        transaction: { select: { totalValue: true, pickupFee: true, netValue: true } },
      },
    });
    return Promise.all(
      deposits.map(async (deposit) => ({
        ...(await this.withEstimate(deposit)),
        customerName: deposit.customer?.name ?? null,
        customerPhone: deposit.customer?.phone ?? null,
        finalTotal: deposit.transaction ? deposit.transaction.totalValue.toFixed(2) : null,
        finalNetTotal: deposit.transaction ? deposit.transaction.netValue.toFixed(2) : null,
      })),
    );
  }

  async getDeposit(id: string, customerId: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            category: {
              select: {
                name: true,
                description: true,
              },
            },
          },
        },
        unit: {
          select: {
            id: true,
            name: true,
            address: true,
            serviceStatus: true,
            latitude: true,
            longitude: true,
          },
        },
        courier: {
          select: { id: true, name: true, phone: true },
        },
        trackings: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }

    if (deposit.customerId !== customerId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Anda tidak boleh melihat data ini.' });
    }

    return this.withEstimate(deposit);
  }

  async cancelDeposit(id: string, customerId: string, reason: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
    });

    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }

    if (deposit.customerId !== customerId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Anda tidak boleh membatalkan data ini.' });
    }

    if (deposit.status !== 'menunggu') {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan dengan status Menunggu yang bisa dibatalkan.' });
    }

    if (!reason || reason.trim() === '') {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: 'Alasan pembatalan wajib diisi.' });
    }

    const withItems = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.deposit.updateMany({
        where: { id, status: 'menunggu' },
        data: { status: 'dibatalkan', cancelledAt: new Date(), cancellationReason: reason },
      });
      if (count === 0) {
        throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan dengan status Menunggu yang bisa dibatalkan.' });
      }
      await tx.transactionEvent.create({
        data: {
          depositId: id,
          eventType: 'CANCELLED',
          oldStatus: 'menunggu',
          newStatus: 'dibatalkan',
          actorId: customerId,
          reason,
        },
      });
      return tx.deposit.findUnique({ where: { id }, include: { items: true } });
    });
    return this.mapDeposit(withItems!);
  }

  // E8: cancellation after confirmation (BSD-62)
  async cancelConfirmed(id: string, customerId: string, reason: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
    });

    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }

    if (deposit.customerId !== customerId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Anda tidak boleh membatalkan data ini.' });
    }

    if (deposit.status !== 'selesai') {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Selesai yang bisa dibatalkan setelah konfirmasi.' });
    }

    if (!reason || reason.trim() === '') {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: 'Alasan pembatalan wajib diisi.' });
    }

    const withItems = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.deposit.updateMany({
        where: { id, status: 'selesai' },
        data: { status: 'dibatalkan', cancelledAt: new Date(), cancellationReason: reason },
      });
      if (count === 0) {
        throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Selesai yang bisa dibatalkan setelah konfirmasi.' });
      }
      await tx.transactionEvent.create({
        data: {
          depositId: id,
          eventType: 'CANCELLED_AFTER_CONFIRMATION',
          oldStatus: 'selesai',
          newStatus: 'dibatalkan',
          actorId: customerId,
          reason,
        },
      });
      return tx.deposit.findUnique({ where: { id }, include: { items: true } });
    });
    return this.mapDeposit(withItems!);
  }

  // E8: correction after confirmation (BSD-62)
  async correctAfterConfirmation(id: string, customerId: string, items: { categoryId: string; actualWeight?: string }[]) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
    });

    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }

    if (deposit.customerId !== customerId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Anda tidak boleh mengkoreksi data ini.' });
    }

    if (deposit.status !== 'selesai') {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Selesai yang bisa dikoreksi setelah konfirmasi.' });
    }

    // Update items with actual weight
    for (const item of items) {
      const updated = await this.prisma.depositItem.update({
        where: { id: item.categoryId },
        data: {
          actualWeight: item.actualWeight ? new Decimal(item.actualWeight) : { set: new Decimal(0) },
        },
      });
      if (!updated) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: `Item ${item.categoryId} tidak ditemukan.` });
      }
    }

    // Record event for correction
    await this.prisma.transactionEvent.create({
      data: {
        depositId: deposit.id,
        eventType: 'CORRECTION',
        oldStatus: 'selesai',
        newStatus: 'selesai',
        actorId: customerId,
        metadata: { items, reason: 'Koreksi data setelah konfirmasi' },
      },
    });

    const withItems = await this.prisma.deposit.findUnique({
      where: { id: deposit.id },
      include: { items: true },
    });
    return this.mapDeposit(withItems!);
  }

  // E8: calculate total value for confirmed deposit (BSD-60)
  async calculateConfirmedValue(id: string, _petugasId: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            category: true,
          },
        },
      },
    });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    if (deposit.status !== 'selesai') {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Selesai yang bisa dihitung nilai.' });
    }
    // Calculate total weight and value
    const items = deposit.items;
    const { totalWeight, totalValue } = depositTotals(items);
    return {
      totalWeight: totalWeight.toFixed(3),
      totalValue: totalValue.toFixed(2),
      items: items.map(item => ({
        id: item.id,
        categoryId: item.categoryId,
        actualWeight: item.actualWeight,
        unitPriceSnapshot: item.unitPriceSnapshot,
        lineTotal: lineTotalOf(item).toFixed(2),
      })),
    };
  }

  async updateStatus(id: string, petugasId: string, status: 'diproses') {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
    });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    // Unit membership check
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    // Status dicek di dalam WHERE agar dua petugas yang menekan bersamaan tidak sama-sama lolos.
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.deposit.updateMany({
        where: { id, status: 'menunggu' },
        data: { status, processedAt: new Date() },
      });
      if (count === 0) {
        throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Menunggu yang bisa diproses.' });
      }
      await tx.transactionEvent.create({
        data: {
          depositId: id,
          eventType: 'STATUS_UPDATE',
          oldStatus: 'menunggu',
          newStatus: 'diproses',
          actorId: petugasId,
        },
      });
    });

    const withItems = await this.prisma.deposit.findUnique({
      where: { id },
      include: {
        items: { include: { category: { select: { name: true, description: true } } } },
        unit: { select: { id: true, name: true, address: true } },
        customer: { select: { id: true, name: true, phone: true } },
      },
    });
    return {
      ...(await this.withEstimate(withItems)),
      customerName: withItems?.customer?.name ?? null,
      customerPhone: withItems?.customer?.phone ?? null,
    };
  }

  async updateWeight(id: string, petugasId: string, items: UpdateWeightDto['items']) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
    });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    if (deposit.status !== 'diproses') {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Diproses yang bisa input berat.' });
    }
    // Unit membership check
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    // Item harus milik pengajuan ini; kategori akhir dipakai untuk snapshot harga.
    const existingItems = await this.prisma.depositItem.findMany({
      where: { depositId: id },
      select: { id: true, categoryId: true },
    });
    const categoryOf = new Map(existingItems.map((item) => [item.id, item.categoryId]));
    for (const item of items) {
      if (!categoryOf.has(item.itemId)) {
        throw new NotFoundException({
          code: 'NOT_FOUND',
          message: `Item ${item.itemId} tidak ditemukan di pengajuan ini.`,
        });
      }
    }

    // Koreksi kategori oleh petugas hanya boleh ke kategori aktif (FR-11).
    const finalCategory = new Map(
      items.map((item) => [item.itemId, item.categoryId ?? categoryOf.get(item.itemId)!]),
    );
    for (const item of items) {
      if (!item.categoryId || item.categoryId === categoryOf.get(item.itemId)) continue;
      const category = await this.prisma.wasteCategory.findUnique({
        where: { id: item.categoryId },
        select: { status: true },
      });
      if (!category || category.status !== 'active') {
        throw new BadRequestException({ code: 'BAD_REQUEST', message: 'Kategori pengganti tidak tersedia.' });
      }
    }

    // Snapshot harga diambil server dari harga aktif unit, bukan dari klien (BSD-58).
    const prices = await this.prices.resolveActive(deposit.unitId, [...new Set(finalCategory.values())]);
    for (const categoryId of finalCategory.values()) {
      if (!prices.get(categoryId)) {
        throw new BadRequestException({
          code: 'BAD_REQUEST',
          message: 'Harga aktif untuk salah satu jenis sampah belum tersedia. Hubungi admin sebelum menimbang.',
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of items) {
        const categoryId = finalCategory.get(item.itemId)!;
        const price = prices.get(categoryId)!;
        const { count } = await tx.depositItem.updateMany({
          where: { id: item.itemId, depositId: id },
          data: {
            actualWeight: new Decimal(item.actualWeight),
            categoryId,
            unitPriceSnapshot: price,
            lineTotal: lineTotalOf({ actualWeight: item.actualWeight, unitPriceSnapshot: price }),
          },
        });
        if (count === 0) {
          throw new NotFoundException({ code: 'NOT_FOUND', message: `Item ${item.itemId} tidak ditemukan di pengajuan ini.` });
        }
      }
      await tx.transactionEvent.create({
        data: {
          depositId: id,
          eventType: 'WEIGHT_UPDATE',
          oldStatus: 'diproses',
          newStatus: 'diproses',
          actorId: petugasId,
          metadata: {
            items: items.map(({ itemId, actualWeight }) => {
              const categoryId = finalCategory.get(itemId)!;
              return {
                itemId,
                actualWeight,
                categoryId,
                unitPriceSnapshot: prices.get(categoryId)!.toFixed(2),
              };
            }),
          },
        },
      });
    });

    const withItems = await this.prisma.deposit.findUnique({
      where: { id },
      include: {
        items: { include: { category: { select: { name: true, description: true } } } },
        unit: { select: { id: true, name: true, address: true } },
        customer: { select: { id: true, name: true, phone: true } },
      },
    });
    return {
      ...(await this.withEstimate(withItems)),
      customerName: withItems?.customer?.name ?? null,
      customerPhone: withItems?.customer?.phone ?? null,
    };
  }

  async calculateValue(id: string, petugasId: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            category: true,
          },
        },
      },
    });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    if (deposit.status !== 'diproses') {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Diproses yang bisa kalkulasi nilai.' });
    }
    // Unit membership check
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);
    this.assertWeighed(deposit.items);

    const items = deposit.items;
    const { totalWeight, totalValue } = depositTotals(items);
    return {
      totalWeight: totalWeight.toFixed(3),
      totalValue: totalValue.toFixed(2),
      items: items.map(item => ({
        id: item.id,
        categoryId: item.categoryId,
        actualWeight: item.actualWeight,
        unitPriceSnapshot: item.unitPriceSnapshot,
        lineTotal: lineTotalOf(item).toFixed(2),
      })),
    };
  }

  async confirmTransaction(id: string, petugasId: string, idempotencyKey: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            category: true,
          },
        },
      },
    });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    // Unit membership check
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    const result = await this.prisma.$transaction(async (tx) => {
      // Retry dengan kunci sama mengembalikan transaksi lama tanpa menulis ulang (TC-09).
      const existing = await tx.transaction.findUnique({
        where: { idempotencyKey },
        include: { deposit: { include: { items: true } } },
      });
      if (existing) {
        if (existing.depositId !== id) {
          throw new ConflictException({ code: 'DUPLICATE', message: 'Kunci idempotensi sudah dipakai pengajuan lain.' });
        }
        return existing;
      }
      if (deposit.status !== 'diproses') {
        const confirmed = await tx.transaction.findUnique({ where: { depositId: id }, select: { id: true } });
        if (confirmed) {
          throw new ConflictException({ code: 'DUPLICATE', message: 'Pengajuan sudah dikonfirmasi.' });
        }
        throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Hanya pengajuan Diproses yang bisa dikonfirmasi.' });
      }
      this.assertWeighed(deposit.items);
      const { totalWeight, totalValue } = depositTotals(deposit.items);
      const pickupFee = new Decimal(deposit.pickupFee ?? 0);
      const netValue = calculateNetValue(totalValue, pickupFee);

      // Status dicek di WHERE: dua konfirmasi bersamaan tidak boleh membuat dua transaksi.
      const { count } = await tx.deposit.updateMany({
        where: { id, status: 'diproses' },
        data: {
          status: 'selesai',
          completedAt: new Date(),
          ...(deposit.depositMethod === 'pickup' ? { pickupStatus: 'selesai_jemput' } : {}),
        },
      });
      if (count === 0) {
        throw new ConflictException({ code: 'DUPLICATE', message: 'Pengajuan sudah dikonfirmasi.' });
      }

      if (deposit.depositMethod === 'pickup') {
        await tx.pickupTracking.create({
          data: {
            depositId: deposit.id,
            courierId: deposit.courierId ?? petugasId,
            status: 'selesai_jemput',
            latitude: deposit.pickupLatitude,
            longitude: deposit.pickupLongitude,
            etaMinutes: 0,
            note: 'Penimbangan dan konfirmasi transaksi selesai di lokasi (simulasi).',
            isSimulated: true,
          },
        });
      }

      let transaction;
      try {
        transaction = await tx.transaction.create({
          data: {
            depositId: deposit.id,
            customerId: deposit.customerId,
            unitId: deposit.unitId,
            totalWeight,
            totalValue,
            pickupFee,
            netValue,
            confirmedBy: petugasId,
            status: 'active',
            idempotencyKey,
          },
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'P2002') {
          throw new ConflictException({ code: 'DUPLICATE', message: 'Kunci idempotensi sudah dipakai transaksi lain.' });
        }
        throw error;
      }

      // Sinkronisasi stok sampah di sorting hub per unit & kategori.
      for (const item of deposit.items) {
        const weight = new Decimal(item.actualWeight?.toString() ?? '0');
        if (weight.gt(0)) {
          await tx.sortingHubStock.upsert({
            where: {
              unitId_categoryId: { unitId: deposit.unitId, categoryId: item.categoryId },
            },
            create: {
              unitId: deposit.unitId,
              categoryId: item.categoryId,
              availableWeight: weight,
            },
            update: {
              availableWeight: { increment: weight },
            },
          });
        }
      }

      await tx.transactionEvent.createMany({
        data: [
          { depositId: deposit.id, transactionId: transaction.id, eventType: 'STATUS_UPDATE', oldStatus: 'diproses', newStatus: 'diproses', actorId: petugasId },
          { depositId: deposit.id, transactionId: transaction.id, eventType: 'STATUS_UPDATE', oldStatus: 'diproses', newStatus: 'selesai', actorId: petugasId },
        ],
      });
      return transaction;
    });
    return this.mapTransaction(result);
  }

  /** Petugas menolak/membatalkan pengajuan dengan alasan wajib (aturan 8). */
  async rejectByPetugas(id: string, petugasId: string, reason: string) {
    const deposit = await this.prisma.deposit.findUnique({ where: { id } });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    if (deposit.status !== 'menunggu' && deposit.status !== 'diproses') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Hanya pengajuan Menunggu atau Diproses yang dapat ditolak.',
      });
    }
    if (!reason?.trim() || reason.trim().length < 5) {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Alasan penolakan minimal 5 karakter.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.deposit.updateMany({
        where: { id, status: { in: ['menunggu', 'diproses'] } },
        data: { status: 'dibatalkan', cancelledAt: new Date(), cancellationReason: reason.trim() },
      });
      if (count === 0) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Pengajuan tidak dapat dibatalkan pada status saat ini.',
        });
      }
      await tx.transactionEvent.create({
        data: {
          depositId: id,
          eventType: 'REJECTED_BY_STAFF',
          oldStatus: deposit.status,
          newStatus: 'dibatalkan',
          actorId: petugasId,
          reason: reason.trim(),
        },
      });
      return tx.deposit.findUnique({
        where: { id },
        include: {
          items: { include: { category: { select: { name: true, description: true } } } },
          unit: { select: { id: true, name: true, address: true } },
          customer: { select: { id: true, name: true, phone: true } },
          courier: { select: { id: true, name: true, phone: true } },
        },
      });
    });

    return {
      ...(await this.withEstimate(updated)),
      customerName: updated?.customer?.name ?? null,
      customerPhone: updated?.customer?.phone ?? null,
      finalTotal: null,
      finalNetTotal: null,
    };
  }

  /** Petugas mengambil tugas penjemputan & mulai menuju lokasi (mode simulasi tracking). */
  async assignCourier(id: string, petugasId: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
      include: { unit: { select: { latitude: true, longitude: true } } },
    });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    if (deposit.depositMethod !== 'pickup') {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Penugasan kurir hanya berlaku untuk metode Jemput di Lokasi.',
      });
    }
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    const midLat =
      deposit.unit?.latitude && deposit.pickupLatitude
        ? new Decimal(
            ((Number(deposit.unit.latitude) + Number(deposit.pickupLatitude)) / 2).toFixed(6),
          )
        : deposit.unit?.latitude ?? deposit.pickupLatitude;
    const midLng =
      deposit.unit?.longitude && deposit.pickupLongitude
        ? new Decimal(
            ((Number(deposit.unit.longitude) + Number(deposit.pickupLongitude)) / 2).toFixed(6),
          )
        : deposit.unit?.longitude ?? deposit.pickupLongitude;

    await this.prisma.$transaction(async (tx) => {
      await tx.deposit.update({
        where: { id },
        data: {
          courierId: petugasId,
          pickupStatus: 'menuju_lokasi',
          ...(deposit.status === 'menunggu' ? { status: 'diproses', processedAt: new Date() } : {}),
        },
      });
      await tx.pickupTracking.create({
        data: {
          depositId: id,
          courierId: petugasId,
          status: 'menuju_lokasi',
          latitude: midLat,
          longitude: midLng,
          etaMinutes: 12,
          note: 'Kurir sedang dalam perjalanan menuju titik penjemputan (simulasi).',
          isSimulated: true,
        },
      });
      await tx.transactionEvent.create({
        data: {
          depositId: id,
          eventType: 'COURIER_ASSIGNED',
          oldStatus: deposit.status,
          newStatus: deposit.status === 'menunggu' ? 'diproses' : deposit.status,
          actorId: petugasId,
          metadata: { pickupStatus: 'menuju_lokasi' },
        },
      });
    });

    return this.getTracking(id, petugasId, 'petugas');
  }

  /** Pembaruan status/koordinat kurir saat penjemputan berlangsung. */
  async updateTracking(id: string, petugasId: string, dto: UpdatePickupTrackingDto) {
    const deposit = await this.prisma.deposit.findUnique({ where: { id } });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    if (deposit.depositMethod !== 'pickup') {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Pelacakan kurir hanya berlaku untuk metode Jemput di Lokasi.',
      });
    }
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    const defaultNotes: Record<UpdatePickupTrackingDto['status'], string> = {
      menunggu_kurir: 'Menunggu penugasan kurir unit.',
      menuju_lokasi: 'Kurir sedang menuju lokasi penjemputan (simulasi).',
      tiba_di_lokasi: 'Kurir sudah tiba di lokasi penjemputan.',
      selesai_jemput: 'Sampah telah dijemput dan ditimbang.',
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.deposit.update({
        where: { id },
        data: {
          courierId: deposit.courierId ?? petugasId,
          pickupStatus: dto.status,
        },
      });
      await tx.pickupTracking.create({
        data: {
          depositId: id,
          courierId: petugasId,
          status: dto.status,
          latitude: dto.latitude ? new Decimal(dto.latitude) : deposit.pickupLatitude,
          longitude: dto.longitude ? new Decimal(dto.longitude) : deposit.pickupLongitude,
          etaMinutes: dto.etaMinutes ?? (dto.status === 'tiba_di_lokasi' ? 0 : 8),
          note: dto.note?.trim() || defaultNotes[dto.status],
          isSimulated: true,
        },
      });
    });

    return this.getTracking(id, petugasId, 'petugas');
  }

  /** Mengambil status & linimasa tracking kurir (nasabah pemilik atau petugas unit). */
  async getTracking(id: string, userId: string, role: string) {
    const deposit = await this.prisma.deposit.findUnique({
      where: { id },
      include: {
        unit: { select: { id: true, name: true, address: true, latitude: true, longitude: true } },
        courier: { select: { id: true, name: true, phone: true } },
        trackings: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    if (role === 'nasabah' && deposit.customerId !== userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Anda tidak boleh melihat data ini.' });
    }
    if (role === 'petugas') {
      await this.unitAccess.assertStaffOfUnit(userId, deposit.unitId);
    }

    return {
      depositId: deposit.id,
      code: this.ticketCode(deposit.id),
      depositMethod: deposit.depositMethod,
      pickupStatus: deposit.pickupStatus,
      pickupAddress: deposit.pickupAddress,
      pickupLatitude: deposit.pickupLatitude,
      pickupLongitude: deposit.pickupLongitude,
      scheduledPickupAt: deposit.scheduledPickupAt,
      pickupFee: deposit.pickupFee,
      unit: deposit.unit,
      courier: deposit.courier,
      isSimulated: true,
      trackings: deposit.trackings,
    };
  }

  /** Nasabah memuat ulang token QR dinamis (berlaku 5 menit). */
  async refreshQr(id: string, customerId: string) {
    const deposit = await this.prisma.deposit.findUnique({ where: { id } });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    if (deposit.customerId !== customerId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Anda tidak boleh mengakses data ini.' });
    }

    const qrToken = this.generateQrToken();
    const qrExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await this.prisma.deposit.update({
      where: { id },
      data: { qrToken, qrExpiresAt },
    });

    return { depositId: id, code: this.ticketCode(id), qrToken, qrExpiresAt };
  }

  /** Petugas memverifikasi QR transaksi nasabah sebelum konfirmasi. */
  async verifyQr(id: string, petugasId: string, qrToken: string) {
    const deposit = await this.prisma.deposit.findUnique({ where: { id } });
    if (!deposit) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pengajuan tidak ditemukan.' });
    }
    await this.unitAccess.assertStaffOfUnit(petugasId, deposit.unitId);

    const tokenInput = qrToken.trim();
    const matchesToken = deposit.qrToken && tokenInput === deposit.qrToken;
    const matchesTicket = tokenInput === this.ticketCode(deposit.id);
    if (!matchesToken && !matchesTicket) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: 'QR Code tidak cocok dengan pengajuan ini.' });
    }
    if (matchesToken && deposit.qrExpiresAt && deposit.qrExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException({
        code: 'QR_EXPIRED',
        message: 'QR Code sudah kedaluwarsa. Minta nasabah memuat ulang QR.',
      });
    }

    await this.prisma.transactionEvent.create({
      data: {
        depositId: id,
        eventType: 'QR_VERIFIED',
        oldStatus: deposit.status,
        newStatus: deposit.status,
        actorId: petugasId,
        metadata: { via: matchesToken ? 'qr_token' : 'ticket_code' },
      },
    });

    return { valid: true, depositId: id, code: this.ticketCode(id), verifiedAt: new Date().toISOString() };
  }

  /**
   * Harga aktif per kategori pada tanggal berjalan: harga unit menimpa harga global.
   * Aturannya tinggal di modul harga; dipakai untuk estimasi tampilan (bukan nilai final).
   */
  private activePrices(unitId: string, categoryIds: string[], at = new Date()) {
    return this.prices.resolveActive(unitId, categoryIds, at);
  }

  /** Kode tiket untuk ditampilkan/diucapkan ke petugas. */
  private ticketCode(id: string) {
    return `BSD-${new Date().getFullYear()}-${id.slice(0, 6).toUpperCase()}`;
  }

  /** Tanpa berat aktual + snapshot harga, nilai transaksi akan nol; tolak lebih awal. */
  private assertWeighed(items: { actualWeight: unknown; unitPriceSnapshot: unknown }[]) {
    if (items.some((item) => item.actualWeight === null || item.unitPriceSnapshot === null)) {
      throw new BadRequestException({
        code: 'BAD_REQUEST',
        message: 'Berat aktual dan harga per jenis wajib lengkap sebelum konfirmasi.',
      });
    }
  }

  /** Pengajuan + estimasi nilai berlabel "bukan nilai final" (FR-08). */
  private async withEstimate(deposit: any) {
    const base = this.mapDeposit(deposit);
    const categoryIds = [...new Set(base.items.map((item: any) => item.categoryId))] as string[];
    const prices = categoryIds.length
      ? await this.activePrices(deposit.unitId, categoryIds, deposit.submittedAt ?? new Date())
      : new Map<string, any>();

    let total = new Decimal(0);
    const items = base.items.map((item: any) => {
      const price = prices.get(item.categoryId) ?? null;
      const estimatedValue =
        price === null ? null : new Decimal(item.estimatedWeight).mul(price).toFixed(2);
      if (estimatedValue !== null) total = total.add(estimatedValue);
      return { ...item, pricePerKg: price, estimatedValue };
    });

    const pickupFee = new Decimal(deposit.pickupFee ?? 0);
    const estimatedNetTotal = calculateNetValue(total, pickupFee);

    return {
      ...base,
      code: this.ticketCode(deposit.id),
      unitName: deposit.unit?.name ?? null,
      unitAddress: deposit.unit?.address ?? null,
      courierName: deposit.courier?.name ?? null,
      courierPhone: deposit.courier?.phone ?? null,
      estimatedTotal: total.toFixed(2),
      estimatedNetTotal: estimatedNetTotal.toFixed(2),
      estimatedValueLabel: 'bukan nilai final',
      items,
    };
  }

  private mapDeposit(deposit: any) {
    return {
      id: deposit.id,
      unitId: deposit.unitId,
      depositMethod: deposit.depositMethod ?? 'dropoff',
      status: deposit.status,
      pickupStatus: deposit.pickupStatus ?? null,
      courierId: deposit.courierId ?? null,
      pickupAddress: deposit.pickupAddress ?? null,
      pickupLatitude: deposit.pickupLatitude ?? null,
      pickupLongitude: deposit.pickupLongitude ?? null,
      pickupNotes: deposit.pickupNotes ?? null,
      scheduledPickupAt: deposit.scheduledPickupAt ?? null,
      pickupFee: deposit.pickupFee ? new Decimal(deposit.pickupFee).toFixed(2) : '0.00',
      dryWasteConfirmed: deposit.dryWasteConfirmed === true,
      wastePhotoUrl: deposit.wastePhotoUrl ?? null,
      qrToken: deposit.qrToken ?? null,
      qrExpiresAt: deposit.qrExpiresAt ?? null,
      submittedAt: deposit.submittedAt,
      cancelledAt: deposit.cancelledAt,
      cancellationReason: deposit.cancellationReason,
      notes: deposit.notes,
      trackings: deposit.trackings ?? undefined,
      items: (deposit.items ?? []).map((item: any) => ({
        id: item.id,
        categoryId: item.categoryId,
        categoryName: item.category?.name,
        categoryDescription: item.category?.description,
        estimatedWeight: item.estimatedWeight,
        actualWeight: item.actualWeight,
        unitPriceSnapshot: item.unitPriceSnapshot,
        lineTotal: item.lineTotal,
        inspectionStatus: item.inspectionStatus,
        rejectionReason: item.rejectionReason,
        createdAt: item.createdAt,
      })),
    };
  }

  private mapTransaction(transaction: any) {
    return {
      id: transaction.id,
      depositId: transaction.depositId,
      customerId: transaction.customerId,
      unitId: transaction.unitId,
      totalWeight: transaction.totalWeight,
      totalValue: transaction.totalValue,
      pickupFee: transaction.pickupFee ?? '0.00',
      netValue: transaction.netValue ?? transaction.totalValue,
      confirmedBy: transaction.confirmedBy,
      confirmedAt: transaction.confirmedAt,
      status: transaction.status,
      idempotencyKey: transaction.idempotencyKey,
    };
  }
}
