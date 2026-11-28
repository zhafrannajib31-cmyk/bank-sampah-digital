import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/guards/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/guards/current-user.decorator';
import { ReminderService } from './reminder.service';

@ApiTags('reminders')
@Controller('notifications/reminders')
@UseGuards(JwtAuthGuard, RoleGuard)
@Roles('nasabah')
export class ReminderController {
  constructor(private readonly reminderService: ReminderService) {}

  @Get()
  @ApiOperation({ summary: 'Jadwal dan status pengingat pemilahan mingguan (simulasi)' })
  async list(@CurrentUser('sub') userId: string) {
    return this.reminderService.list(userId);
  }
}
