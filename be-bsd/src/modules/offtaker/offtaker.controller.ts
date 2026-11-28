import { Body, Controller, Get, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/guards/roles.decorator';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { CreateOfftakerSaleDto } from './dto/create-offtaker-sale.dto';
import { OfftakerService } from './offtaker.service';

@ApiTags('offtaker')
@Controller('offtaker')
@UseGuards(RoleGuard)
@Roles('admin')
export class OfftakerController {
  constructor(private readonly offtakerService: OfftakerService) {}

  @Post('sales')
  @ApiOperation({ summary: 'Catat penjualan ke off-taker dan potong stok sorting hub (admin)' })
  async create(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateOfftakerSaleDto,
  ) {
    return this.offtakerService.create(userId, dto);
  }

  @Get('sales')
  @ApiOperation({ summary: 'Riwayat penjualan ke off-taker (admin)' })
  async list(@Query('unitId', new ParseUUIDPipe({ optional: true })) unitId?: string) {
    return this.offtakerService.list(unitId);
  }
}
