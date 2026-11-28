import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/guards/roles.decorator';
import { RoleGuard } from '../../common/guards/roles.guard';
import { ClaimReferralDto } from './dto/claim-referral.dto';
import { CreateWithdrawalDto } from './dto/create-withdrawal.dto';
import { WithdrawalService } from './withdrawal.service';

@ApiTags('withdrawals')
@Controller('withdrawals')
@UseGuards(RoleGuard)
@Roles('nasabah')
export class WithdrawalController {
  constructor(private readonly withdrawalService: WithdrawalService) {}

  @Get()
  @ApiOperation({ summary: 'Riwayat pencairan saldo, saldo tersedia, & status promo (nasabah)' })
  async list(@Req() req: any) {
    const userId = req.user?.sub;
    return this.withdrawalService.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Ajukan pencairan saldo ke e-wallet/rekening (simulasi, idempotent)' })
  async create(@Req() req: any, @Body() dto: CreateWithdrawalDto) {
    const userId = req.user?.sub;
    return this.withdrawalService.create(userId, dto);
  }

  @Post('promo/welcome')
  @ApiOperation({ summary: 'Klaim Bonus Saldo Awal Rp5.000 (100 pendaftar pertama)' })
  async claimWelcome(@Req() req: any) {
    const userId = req.user?.sub;
    return this.withdrawalService.claimWelcomeBonus(userId);
  }

  @Post('promo/referral')
  @ApiOperation({ summary: 'Klaim bonus referral pengguna baru' })
  async claimReferral(@Req() req: any, @Body() dto: ClaimReferralDto) {
    const userId = req.user?.sub;
    return this.withdrawalService.claimReferral(userId, dto.referralCode);
  }
}
