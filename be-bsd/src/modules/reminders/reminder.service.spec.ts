import { ReminderService } from './reminder.service';
import {
  isPilotNasabah,
  weeklyReminderSchedule,
  weeklyReminderTitle,
} from './reminder-schedule';

describe('weeklyReminderSchedule', () => {
  it('schedules next Monday 08.00 WIB for a weekday', () => {
    const schedule = weeklyReminderSchedule(new Date('2026-11-27T00:00:00.000Z'));
    expect(schedule.nextAt).toBe('2026-11-30T01:00:00.000Z');
    expect(schedule.weekKey).toBe('2026-11-30');
    expect(schedule.isSimulated).toBe(true);
  });

  it('moves to the following Monday once this Monday 08.00 WIB has passed', () => {
    const schedule = weeklyReminderSchedule(new Date('2026-11-30T02:00:00.000Z'));
    expect(schedule.nextAt).toBe('2026-12-07T01:00:00.000Z');
  });
});

describe('isPilotNasabah', () => {
  const base = { role: 'nasabah', status: 'active' };

  it('accepts seeded pilot account and nasabah with a pilot deposit', () => {
    expect(isPilotNasabah({ ...base, id: '44444444-4444-4444-8444-444444444444' })).toBe(true);
    expect(
      isPilotNasabah({
        ...base,
        id: 'other',
        deposits: [{ unitId: '11111111-1111-4111-8111-111111111111' }],
      }),
    ).toBe(true);
  });

  it('rejects non-pilot and inactive users', () => {
    expect(isPilotNasabah({ ...base, id: 'other' })).toBe(false);
    expect(
      isPilotNasabah({
        ...base,
        id: '44444444-4444-4444-8444-444444444444',
        status: 'inactive',
      }),
    ).toBe(false);
  });
});

describe('ReminderService.generateWeeklyReminders', () => {
  it('creates one reminder per pilot user per week', async () => {
    let existing: { id: string } | null = null;
    const create = jest.fn(async () => ({ id: 'reminder-1' }));
    const db: any = {
      user: {
        findMany: jest.fn().mockResolvedValue([
          { id: '44444444-4444-4444-8444-444444444444', role: 'nasabah', status: 'active', deposits: [] },
          { id: 'other', role: 'nasabah', status: 'active', deposits: [] },
        ]),
      },
      notification: {
        findFirst: jest.fn(async () => existing),
        create,
      },
    };
    const service = new ReminderService(db);
    const now = new Date('2026-11-27T00:00:00.000Z');

    const first = await service.generateWeeklyReminders(now);
    expect(first).toMatchObject({ recipients: 1, created: 1, weekKey: '2026-11-30', isSimulated: true });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ title: weeklyReminderTitle('2026-11-30') }),
    });

    existing = { id: 'reminder-1' };
    const second = await service.generateWeeklyReminders(now);
    expect(second.created).toBe(0);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
