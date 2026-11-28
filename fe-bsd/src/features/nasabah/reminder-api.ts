import { registerMockRoutes, request } from "@/lib/api";

export interface ReminderSchedule {
  frequency: "mingguan";
  day: string;
  time: string;
  timezone: string;
  nextAt: string;
  weekKey: string;
  isSimulated: boolean;
}

export interface ReminderItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  status: "baru" | "dibaca";
}

export interface ReminderSummary {
  schedule: ReminderSchedule;
  isSimulated: boolean;
  items: ReminderItem[];
}

export const reminderApi = {
  schedule: (signal?: AbortSignal) =>
    request<ReminderSummary>("/notifications/reminders", { signal }),
};

// DATA SIMULASI: dipakai hanya saat NEXT_PUBLIC_API_URL kosong (mode mock FE).
registerMockRoutes({
  "GET /notifications/reminders": async () => ({
    schedule: {
      frequency: "mingguan",
      day: "Senin",
      time: "08.00 WIB",
      timezone: "Asia/Jakarta",
      nextAt: "2026-12-07T01:00:00.000Z",
      weekKey: "2026-12-07",
      isSimulated: true,
    },
    isSimulated: true,
    items: [
      {
        id: "reminder-simulasi-1",
        title: "Pengingat pemilahan mingguan · 2026-11-30",
        message:
          "Yuk pilah sampah minggu ini: pisahkan plastik, kertas, dan logam sebelum jemput kurir. (Data simulasi pilot Cikutra / Widyatama.)",
        createdAt: "2026-11-30T01:00:00.000Z",
        readAt: null,
        status: "baru",
      },
    ],
  }),
});
