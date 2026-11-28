import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import {
  isPilotNasabah,
  weeklyReminderSchedule,
  weeklyReminderTitle,
} from './reminder-schedule';

const MESSAGE =
  'Yuk pilah sampah minggu ini: pisahkan plastik, kertas, dan logam sebelum jemput kurir. ' +
  'Pengingat ini adalah data simulasi untuk pilot Cikutra / Universitas Widyatama.';

@Injectable()
export class ReminderService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    // DB bisa belum siap saat boot; kegagalan generasi tidak boleh menghentikan aplikasi.
    void this.generateWeeklyReminders().catch(() => undefined);
    this.scheduleNext();
  }

  onModuleDestroy() {
    if (this.timer) clearTimeout(this.timer);
  }

  /** setTimeout mingguan tanpa dependency baru; jalankan ulang setelah setiap generasi. */
  private scheduleNext() {
    const { nextAt } = weeklyReminderSchedule();
    const delay = Math.max(60_000, new Date(nextAt).getTime() - Date.now());
    this.timer = setTimeout(async () => {
      await this.generateWeeklyReminders().catch(() => undefined);
      this.scheduleNext();
    }, delay);
    this.timer.unref?.();
  }

  /** Idempoten per minggu: judul mingguan dicek dulu agar retry tidak menggandakan notifikasi. */
  async generateWeeklyReminders(now = new Date()) {
    const schedule = weeklyReminderSchedule(now);
    const title = weeklyReminderTitle(schedule.weekKey);
    const users = await this.prisma.user.findMany({
      where: { role: 'nasabah', status: 'active' },
      include: { deposits: { select: { unitId: true } } },
    });
    const recipients = users.filter(isPilotNasabah);

    let created = 0;
    for (const user of recipients) {
      const existing = await this.prisma.notification.findFirst({ where: { userId: user.id, title } });
      if (existing) continue;
      await this.prisma.notification.create({
        data: { userId: user.id, title, message: MESSAGE },
      });
      created += 1;
    }

    return {
      weekKey: schedule.weekKey,
      scheduledFor: schedule.nextAt,
      recipients: recipients.length,
      created,
      isSimulated: true,
    };
  }

  /** Jadwal dan status pengingat untuk nasabah yang sedang masuk. */
  async list(userId: string, now = new Date()) {
    const schedule = weeklyReminderSchedule(now);
    const notifications = await this.prisma.notification.findMany({
      where: { userId, title: { startsWith: 'Pengingat pemilahan mingguan' } },
      orderBy: { createdAt: 'desc' },
      take: 8,
    });

    return {
      schedule,
      isSimulated: true,
      items: notifications.map((notification) => ({
        id: notification.id,
        title: notification.title,
        message: notification.message,
        createdAt: notification.createdAt,
        readAt: notification.readAt,
        status: notification.readAt ? 'dibaca' : 'baru',
      })),
    };
  }
}
