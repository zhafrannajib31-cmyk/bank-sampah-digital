import {
  BadRequestException,
  Controller,
  Post,
  Body,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { mkdirSync, writeFileSync } from 'fs';
import { extname, join } from 'path';
import { RoleGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/guards/roles.decorator';
import { DepositService } from './deposit.service';
import { CreateDepositDto } from './dto/create-deposit.dto';
import { UpdateWeightDto } from './dto/update-weight.dto';
import { ConfirmTransactionDto } from './dto/confirm-transaction.dto';
import { UpdatePickupTrackingDto, VerifyQrDto } from './dto/pickup-tracking.dto';

type UploadedPhoto = { originalname: string; mimetype: string; size: number; buffer: Buffer };

@ApiTags('deposits')
@Controller('deposits')
export class DepositController {
  constructor(private readonly depositService: DepositService) {}

  @Post()
  @ApiOperation({ summary: 'Buat pengajuan setoran baru (nasabah)' })
  @ApiResponse({ status: 201, description: 'Pengajuan dibuat' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak: role nasabah diperlukan' })
  @UseGuards(RoleGuard)
  @Roles('nasabah')
  async create(
    @Body() dto: CreateDepositDto,
    @Req() req: any,
  ) {
    const customerId = req.user?.sub;
    if (!customerId) {
      throw new Error('Customer ID not found in token');
    }
    return this.depositService.create(dto, customerId);
  }

  @Get()
  @ApiOperation({ summary: 'Daftar pengajuan milik nasabah (terbaru dulu)' })
  @ApiResponse({ status: 200, description: 'Daftar pengajuan' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @UseGuards(RoleGuard)
  @Roles('nasabah')
  async list(@Req() req: any) {
    const customerId = req.user?.sub;
    if (!customerId) {
      throw new Error('Customer ID not found in token');
    }
    return this.depositService.listDeposits(customerId);
  }

  // Didaftarkan sebelum `:id` agar "petugas" tidak tertangkap sebagai id.
  @Get('petugas')
  @ApiOperation({ summary: 'Daftar pengajuan unit petugas (terbaru dulu)' })
  @ApiResponse({ status: 200, description: 'Daftar pengajuan unit sendiri' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak: role petugas diperlukan' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async listForUnit(@Req() req: any, @Query('status') status?: string) {
    const petugasId = req.user?.sub;
    if (!petugasId) {
      throw new Error('Petugas ID not found in token');
    }
    return this.depositService.listUnitDeposits(petugasId, status);
  }

  @Post('upload-photo')
  @ApiOperation({ summary: 'Unggah foto bukti sampah kering (nasabah)' })
  @ApiResponse({ status: 201, description: 'URL foto dikembalikan' })
  @UseGuards(RoleGuard)
  @Roles('nasabah')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadPhoto(@UploadedFile() file: UploadedPhoto | undefined) {
    if (!file?.buffer) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: 'Foto sampah wajib diunggah.' });
    }
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException({ code: 'BAD_REQUEST', message: 'File harus berupa gambar (JPG/PNG/WEBP).' });
    }
    const ext = (extname(file.originalname || '').toLowerCase() || '.jpg').replace(/[^a-z0-9.]/g, '');
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.heic'].includes(ext) ? ext : '.jpg';
    const name = `${Date.now()}-${randomUUID()}${safeExt}`;

    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_STORAGE_BUCKET;
    if (supabaseUrl && supabaseKey && bucket) {
      const objectPath = `deposits/${name}`;
      const res = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': file.mimetype,
          'x-upsert': 'true',
        },
        body: new Uint8Array(file.buffer),
      });
      if (!res.ok) {
        throw new BadRequestException({ code: 'UPLOAD_FAILED', message: 'Gagal mengunggah foto. Coba lagi.' });
      }
      return { url: `${supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}` };
    }

    const dir = join(process.cwd(), 'uploads', 'deposits');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), file.buffer);
    return { url: `/uploads/deposits/${name}` };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Lihat status pengajuan (nasabah sendiri)' })
  @ApiResponse({ status: 200, description: 'Status pengajuan' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak' })
  @UseGuards(RoleGuard)
  @Roles('nasabah')
  async get(@Param('id') id: string, @Req() req: any) {
    const customerId = req.user?.sub;
    if (!customerId) {
      throw new Error('Customer ID not found in token');
    }
    return this.depositService.getDeposit(id, customerId);
  }

  @Patch(':id/batal')
  @ApiOperation({ summary: 'Batalkan pengajuan (nasabah, status Menunggu)' })
  @ApiResponse({ status: 200, description: 'Pengajuan dibatalkan' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak' })
  @UseGuards(RoleGuard)
  @Roles('nasabah')
  async cancel(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: { reason: string },
  ) {
    const customerId = req.user?.sub;
    if (!customerId) {
      throw new Error('Customer ID not found in token');
    }
    return this.depositService.cancelDeposit(id, customerId, body.reason);
  }

  // E8: petugas endpoints

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update status (petugas, Menunggu -> Diproses)' })
  @ApiResponse({ status: 200, description: 'Status diupdate' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak: role petugas diperlukan' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async updateStatus(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const petugasId = req.user?.sub;
    if (!petugasId) {
      throw new Error('Petugas ID not found in token');
    }
    return this.depositService.updateStatus(id, petugasId, 'diproses');
  }

  @Patch(':id/weight')
  @ApiOperation({ summary: 'Input berat aktual (petugas)' })
  @ApiResponse({ status: 200, description: 'Berat diupdate' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async updateWeight(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: UpdateWeightDto,
  ) {
    const petugasId = req.user?.sub;
    if (!petugasId) {
      throw new Error('Petugas ID not found in token');
    }
    return this.depositService.updateWeight(id, petugasId, body.items);
  }

  @Post(':id/value')
  @ApiOperation({ summary: 'Hitung nilai (petugas)' })
  @ApiResponse({ status: 200, description: 'Nilai dihitung' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async calculateValue(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    const petugasId = req.user?.sub;
    if (!petugasId) {
      throw new Error('Petugas ID not found in token');
    }
    return this.depositService.calculateValue(id, petugasId);
  }

  @Post(':id/confirm')
  @ApiOperation({ summary: 'Konfirmasi transaksi (petugas, atomik+idempotent)' })
  @ApiResponse({ status: 200, description: 'Transaksi dikonfirmasi' })
  @ApiResponse({ status: 401, description: 'Belum login' })
  @ApiResponse({ status: 403, description: 'Akses ditolak' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async confirm(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: ConfirmTransactionDto,
  ) {
    const petugasId = req.user?.sub;
    if (!petugasId) {
      throw new Error('Petugas ID not found in token');
    }
    return this.depositService.confirmTransaction(id, petugasId, body.idempotencyKey);
  }

  @Patch(':id/tolak')
  @ApiOperation({ summary: 'Tolak/batalkan pengajuan dengan alasan (petugas)' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async reject(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: { reason: string },
  ) {
    const petugasId = req.user?.sub;
    if (!petugasId) throw new Error('Petugas ID not found in token');
    return this.depositService.rejectByPetugas(id, petugasId, body.reason);
  }

  @Patch(':id/assign-courier')
  @ApiOperation({ summary: 'Petugas mengambil tugas jemput dan menuju lokasi (simulasi)' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async assignCourier(@Param('id') id: string, @Req() req: any) {
    const petugasId = req.user?.sub;
    if (!petugasId) throw new Error('Petugas ID not found in token');
    return this.depositService.assignCourier(id, petugasId);
  }

  @Patch(':id/tracking')
  @ApiOperation({ summary: 'Perbarui status/posisi live tracking kurir (simulasi)' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async updateTracking(
    @Param('id') id: string,
    @Req() req: any,
    @Body() dto: UpdatePickupTrackingDto,
  ) {
    const petugasId = req.user?.sub;
    if (!petugasId) throw new Error('Petugas ID not found in token');
    return this.depositService.updateTracking(id, petugasId, dto);
  }

  @Get(':id/tracking')
  @ApiOperation({ summary: 'Lihat status & linimasa tracking kurir penjemputan' })
  @UseGuards(RoleGuard)
  @Roles('nasabah', 'petugas', 'admin')
  async getTracking(@Param('id') id: string, @Req() req: any) {
    const userId = req.user?.sub;
    const role = req.user?.role;
    if (!userId) throw new Error('User ID not found in token');
    return this.depositService.getTracking(id, userId, role);
  }

  @Post(':id/qr')
  @ApiOperation({ summary: 'Muat ulang token QR transaksi nasabah' })
  @UseGuards(RoleGuard)
  @Roles('nasabah')
  async refreshQr(@Param('id') id: string, @Req() req: any) {
    const customerId = req.user?.sub;
    if (!customerId) throw new Error('Customer ID not found in token');
    return this.depositService.refreshQr(id, customerId);
  }

  @Post(':id/verify-qr')
  @ApiOperation({ summary: 'Verifikasi QR Code transaksi nasabah (petugas)' })
  @UseGuards(RoleGuard)
  @Roles('petugas')
  async verifyQr(
    @Param('id') id: string,
    @Req() req: any,
    @Body() dto: VerifyQrDto,
  ) {
    const petugasId = req.user?.sub;
    if (!petugasId) throw new Error('Petugas ID not found in token');
    return this.depositService.verifyQr(id, petugasId, dto.qrToken);
  }
}
