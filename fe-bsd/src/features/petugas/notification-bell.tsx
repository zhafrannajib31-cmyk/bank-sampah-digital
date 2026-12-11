"use client";

import Link from "next/link";
import { Asset } from "@/components/ui";
import { usePetugasQueue } from "./store";

/** Lonceng petugas: jumlah pengajuan yang masih menunggu, mengarah ke antrean. */
export function PetugasNotificationBell() {
  const { deposits, isLoading } = usePetugasQueue();
  const waiting = isLoading ? 0 : deposits.filter((deposit) => deposit.status === "menunggu").length;

  return (
    <div className="relative h-8 w-[63.6667px]">
      <Asset src="/nasabah/home-bell-avatar.svg" width={63.6667} height={32} />
      <Link
        href="/petugas/antrean"
        aria-label={waiting > 0 ? `Notifikasi, ${waiting} pengajuan menunggu` : "Notifikasi"}
        className="absolute -top-[6px] -left-[6px] h-11 w-[38px] rounded-full focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      />
      {waiting > 0 ? (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 left-[17px] flex size-[14px] items-center justify-center rounded-full border border-white bg-[#dc2626] text-[9px] leading-none font-bold text-white"
        >
          {waiting > 9 ? "9+" : waiting}
        </span>
      ) : null}
    </div>
  );
}
