/** DATA SIMULASI: unit/akun pilot Cikutra & Universitas Widyatama dari prisma/seed.ts. */
export const PILOT_UNIT_IDS = new Set([
  '11111111-1111-4111-8111-111111111111',
  '11111111-1111-4111-8111-111111111112',
]);

export const PILOT_USER_IDS = new Set([
  '44444444-4444-4444-8444-444444444444',
]);

export const REMINDER_TITLE_PREFIX = 'Pengingat pemilahan mingguan';

/** Senin 08.00 WIB (UTC+7), tanpa library timezone. */
export function weeklyReminderSchedule(now = new Date()) {
  const jakarta = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const day = jakarta.getUTCDay();
  const daysUntilMonday = day === 1 ? (jakarta.getUTCHours() < 8 ? 0 : 7) : (8 - day) % 7;
  const nextAt = new Date(
    Date.UTC(
      jakarta.getUTCFullYear(),
      jakarta.getUTCMonth(),
      jakarta.getUTCDate() + daysUntilMonday,
      1,
      0,
      0,
    ),
  );

  return {
    frequency: 'mingguan' as const,
    day: 'Senin',
    time: '08.00 WIB',
    timezone: 'Asia/Jakarta',
    nextAt: nextAt.toISOString(),
    weekKey: nextAt.toISOString().slice(0, 10),
    isSimulated: true as const,
  };
}

export function weeklyReminderTitle(weekKey: string): string {
  return `${REMINDER_TITLE_PREFIX} · ${weekKey}`;
}

interface PilotCandidate {
  id: string;
  role: string;
  status: string;
  deposits?: Array<{ unitId: string }>;
}

export function isPilotNasabah(user: PilotCandidate): boolean {
  if (user.role !== 'nasabah' || user.status !== 'active') return false;
  return (
    PILOT_USER_IDS.has(user.id) ||
    Boolean(user.deposits?.some((deposit) => PILOT_UNIT_IDS.has(deposit.unitId)))
  );
}
