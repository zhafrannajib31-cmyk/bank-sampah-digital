"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Asset, EmptyState, ErrorState, LoadingState, StepHeader } from "@/components/ui";
import { statusMeta } from "@/features/nasabah/deposit-ui";
import { formatClock, formatDateTime, formatDayMonth } from "@/features/nasabah/format";
import { reminderApi, type ReminderSummary } from "@/features/nasabah/reminder-api";
import {
  isNewerThan,
  markNotificationsRead,
  useNotifications,
} from "@/features/nasabah/notifications";
import { StepScreen } from "@/features/nasabah/step-screen";
import { cn } from "@/lib/cn";
import { userMessage } from "@/lib/api";

export default function NotifikasiPage() {
  const { items, lastRead, latestAt } = useNotifications();
  // Penanda baca saat halaman dibuka: yang baru tetap disorot selama halaman terbuka.
  const [baseline, setBaseline] = useState<string | null>(null);
  if (baseline === null && lastRead !== null) setBaseline(lastRead);

  const [reminder, setReminder] = useState<ReminderSummary | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [reminderLoading, setReminderLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setReminderLoading(true);
      setReminderError(null);
      try {
        const data = await reminderApi.schedule(controller.signal);
        if (active) setReminder(data);
      } catch (cause) {
        if (active) setReminderError(userMessage(cause));
      } finally {
        if (active) setReminderLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  // Tandai terbaca hanya setelah penanda awal terekam, agar sorotan "baru" tidak ikut hilang.
  useEffect(() => {
    if (baseline !== null) markNotificationsRead(latestAt);
  }, [baseline, latestAt]);

  return (
    <StepScreen>
      <StepHeader title="Notifikasi" subtitle="Perubahan status setoranmu" backHref="/nasabah" />

      <section aria-label="Pengingat pemilahan mingguan" className="flex flex-col gap-[10px]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-bold text-heading">Pengingat Pemilahan</h2>
          <span className="rounded-full bg-blue-light px-2.5 py-0.5 text-[11px] font-semibold text-blue-dark">
            Simulasi
          </span>
        </div>
        {reminderLoading ? (
          <LoadingState label="Memuat jadwal pengingat…" />
        ) : reminderError && !reminder ? (
          <ErrorState
            description={reminderError}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : reminder ? (
          <>
            <p className="text-[12px] leading-[17px] text-subtle">
              {reminder.schedule.day} {reminder.schedule.time} · berikutnya{" "}
              {formatDateTime(reminder.schedule.nextAt)} ({reminder.schedule.timezone})
            </p>
            {reminder.items.length === 0 ? (
              <EmptyState
                title="Belum ada pengingat"
                description="Pengingat mingguan pilot akan muncul di sini."
              />
            ) : (
              <ul className="flex flex-col gap-[10px]">
                {reminder.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-[4px] rounded-[16px] border border-line bg-white px-[15px] py-[12px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] leading-[18px] font-semibold text-heading">
                        {item.title}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-[9px] py-[2px] text-[11px] font-semibold",
                          item.status === "baru"
                            ? "bg-[#fee2e2] text-[#b91c1c]"
                            : "bg-open-bg text-green-dark-active",
                        )}
                      >
                        {item.status === "baru" ? "Belum dibaca" : "Sudah dibaca"}
                      </span>
                    </div>
                    <p className="text-[12px] leading-[17px] text-subtle">{item.message}</p>
                    <p className="text-[12px] leading-[17px] text-subtle">
                      Dibuat {formatDateTime(item.createdAt)}
                      {item.readAt ? ` · Dibaca ${formatDateTime(item.readAt)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </section>

      {items.length === 0 ? (
        <EmptyState
          title="Belum ada notifikasi"
          description="Perubahan status setoran akan muncul di sini."
        />
      ) : (
        <ul className="flex flex-col gap-[10px]">
          {items.map((item) => {
            const unread = isNewerThan(item, baseline);
            return (
              <li key={item.id}>
                <Link
                  href={`/nasabah/setoran/${item.depositId}`}
                  className={cn(
                    "flex items-center gap-3 rounded-[16px] border px-[15px] py-[12px] focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none",
                    unread ? "border-primary bg-[#f0fcf6]" : "border-line bg-white",
                  )}
                >
                  <Asset
                    src={statusMeta[item.status].symbol}
                    width={44}
                    height={44}
                    className="shrink-0"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="flex items-center gap-2 text-[14px] leading-[18px] font-semibold text-heading">
                      {item.title}
                      {unread ? <span className="sr-only">(baru)</span> : null}
                    </span>
                    <span className="text-[12px] leading-[17px] text-subtle">{item.body}</span>
                    <span className="text-[12px] leading-[17px] text-subtle">
                      {formatDayMonth(item.at)} · {formatClock(item.at)}
                    </span>
                  </span>
                  {unread ? (
                    <span aria-hidden className="size-[10px] shrink-0 rounded-full bg-[#dc2626]" />
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="pb-4 text-center text-[12px] font-bold text-black/60">Data contoh (simulasi)</p>
    </StepScreen>
  );
}
