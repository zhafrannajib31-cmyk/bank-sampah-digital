import { Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RoleGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/guards/roles.decorator';
import { CurrentUser } from '../auth/guards/current-user.decorator';

@ApiTags('reports')
@Controller('reports')
@UseGuards(JwtAuthGuard, RoleGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /**
   * Ringkasan dashboard harian untuk petugas (BSD-70).
   * Hanya petugas yang ditugaskan ke unit tertentu yang bisa melihat ringkasan ini.
   */
  @Get('petugas/:unitId')
  @Roles('petugas')
  async getDailySummary(
    @Param('unitId', ParseUUIDPipe) unitId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.reportsService.getDailySummary(unitId, userId);
  }

  @Get('admin/stock')
  @Roles('admin')
  @ApiOperation({ summary: 'Stok sorting hub hingga pabrik (admin)' })
  async getStockSummary() {
    return this.reportsService.getStockSummary();
  }

  @Get('admin/trends')
  @Roles('admin')
  @ApiOperation({ summary: 'Tren jenis sampah dari transaksi selesai (admin)' })
  async getCategoryTrends(
    @Query('days', new ParseIntPipe({ optional: true })) days?: number,
  ) {
    return this.reportsService.getCategoryTrends(days ?? 30);
  }

  @Get('admin/profit')
  @Roles('admin')
  @ApiOperation({ summary: 'Laba-rugi pengelola: fee + margin - promo (admin)' })
  async getProfitSummary() {
    return this.reportsService.getProfitSummary();
  }
}