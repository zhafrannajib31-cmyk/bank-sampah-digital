"use client";

import Link from "next/link";
import { CategoryTile } from "@/features/nasabah/category-tile";
import { formatRupiah, formatWeight } from "@/features/nasabah/format";
import { OFFICER_NAME } from "@/features/petugas/mock-data";
import { PetugasNotificationBell } from "@/features/petugas/notification-bell";
import { usePetugasQueue } from "@/features/petugas/store";

export default function PetugasBerandaPage() {
  const queue = usePetugasQueue();
  const deposits = queue.deposits;
  const unitName = deposits[0]?.unitName ?? "unit Anda";
  const count = (status: string) => deposits.filter((d) => d.status === status).length;
  const waiting = count("menunggu");
  const done = deposits.filter((d) => d.status === "selesai");
  const weighed = done.reduce(
    (sum, d) => sum + d.items.reduce((acc, item) => acc + (item.actualWeight ?? 0), 0),
    0,
  );
  const nilai = done.reduce((sum, d) => sum + (d.finalNetTotal ?? d.finalTotal ?? 0), 0);
  const latest = deposits
    .filter((d) => d.status === "menunggu" || d.status === "diproses")
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .slice(0, 3);
  const firstName = OFFICER_NAME.split(" ")[0];

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="rounded-b-[24px] bg-[linear-gradient(180deg,var(--color-teal-start),var(--color-teal-end))] px-5 pt-10 pb-4">
        <div className="mx-auto flex w-full max-w-[430px] flex-col gap-4 md:max-w-[720px] lg:max-w-[1180px]">
          <div className="flex items-center justify-between">
            <div className="flex flex-col gap-1">
              <p className="font-inter text-[13.5px] leading-[19px] text-white/80">{unitName}</p>
              <h1 className="font-inter text-[19px] leading-[25px] font-bold text-white">
                Halo, {firstName}
              </h1>
            </div>
            <PetugasNotificationBell />
          </div>

          <section
            aria-label="Ringkasan antrean"
            className="flex flex-col gap-3 rounded-[20px] bg-white p-4"
          >
            <div className="flex items-center justify-between">
              <p className="font-inter text-[13.5px] leading-[19px] font-semibold text-subtle">
                Antrean menunggu
              </p>
              <span className="rounded-full bg-blue-light px-2 py-1 font-inter text-[13.5px] leading-[19px] font-semibold text-blue-dark">
                {queue.isLoading ? "Memuat…" : `${waiting} baru`}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-inter text-[40px] leading-[44px] font-bold text-heading">
                {queue.isLoading ? "…" : waiting}
              </span>
              <span className="font-inter text-[14.5px] leading-[21px] text-subtle">
                setoran perlu diproses
              </span>
            </div>
            <Link
              href="/petugas/antrean"
              className="flex h-11 items-center justify-center rounded-xl bg-blue-dark font-inter text-[14.5px] font-semibold text-white hover:bg-blue-dark-hover focus-visible:ring-2 focus-visible:ring-blue-normal focus-visible:outline-none"
            >
              Buka Antrean
            </Link>
          </section>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-4 px-5 pt-4 pb-6 md:max-w-[720px] lg:max-w-[1180px]">
        <section aria-labelledby="perlu-diproses">
          <div className="flex items-center justify-between">
            <h2
              id="perlu-diproses"
              className="font-inter text-[19px] leading-[25px] font-bold text-heading"
            >
              Perlu diproses
            </h2>
            <Link
              href="/petugas/antrean"
              className="inline-flex min-h-11 items-center font-inter text-[14.5px] font-semibold text-blue-dark focus-visible:ring-2 focus-visible:ring-blue-normal focus-visible:outline-none"
            >
              Lihat semua
            </Link>
          </div>

          <ul className="mt-2 flex flex-col gap-3">
            {queue.isLoading ? (
              <li className="py-6 text-center font-inter text-[13.5px] text-subtle" aria-live="polite">
                Memuat pengajuan…
              </li>
            ) : queue.error ? (
              <li
                role="alert"
                className="rounded-[16px] bg-white px-3 py-4 font-inter text-[13.5px] text-subtle"
              >
                Antrean gagal dimuat.{" "}
                <button type="button" onClick={queue.reload} className="font-bold underline">
                  Coba lagi
                </button>
              </li>
            ) : latest.length === 0 ? (
              <li className="py-6 text-center font-inter text-[13.5px] text-subtle">
                Belum ada pengajuan masuk.
              </li>
            ) : null}

            {latest.map((deposit) => (
              <li key={deposit.id} className="flex items-center gap-3 rounded-[16px] bg-white p-3">
                <CategoryTile
                  id={deposit.items[0]?.categoryId ?? ""}
                  name={deposit.items[0]?.categoryName}
                />
                <span className="flex min-w-0 flex-1 flex-col font-inter">
                  <span className="truncate text-[14.5px] leading-[20px] font-semibold text-heading">
                    {deposit.customerName}
                  </span>
                  <span className="truncate text-[13.5px] leading-[19px] text-subtle">
                    {deposit.code} · est.{" "}
                    {formatWeight(deposit.items.reduce((s, i) => s + i.estimatedWeight, 0))}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-blue-light px-2 py-1 font-inter text-[13.5px] leading-[19px] font-semibold text-blue-dark">
                  {deposit.method === "pickup" ? "Jemput" : "Antar"}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Ringkasan hari ini" className="rounded-[16px] bg-white p-4">
          <p className="font-inter text-[13.5px] leading-[19px] font-semibold text-subtle">
            Ringkasan hari ini
          </p>
          <div className="mt-3 flex items-center">
            <div className="flex flex-1 flex-col items-center gap-1">
              <span className="font-inter text-[17.5px] leading-[23px] font-bold text-heading tabular-nums">
                {done.length}
              </span>
              <span className="font-inter text-[13.5px] leading-[19px] text-subtle">Selesai</span>
            </div>
            <span aria-hidden className="h-9 w-px bg-line" />
            <div className="flex flex-1 flex-col items-center gap-1">
              <span className="font-inter text-[17.5px] leading-[23px] font-bold text-heading tabular-nums">
                {formatWeight(weighed)}
              </span>
              <span className="font-inter text-[13.5px] leading-[19px] text-subtle">Total berat</span>
            </div>
            <span aria-hidden className="h-9 w-px bg-line" />
            <div className="flex flex-1 flex-col items-center gap-1">
              <span className="font-inter text-[17.5px] leading-[23px] font-bold text-heading tabular-nums">
                {formatRupiah(nilai)}
              </span>
              <span className="font-inter text-[13.5px] leading-[19px] text-subtle">
                Nilai setoran
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
