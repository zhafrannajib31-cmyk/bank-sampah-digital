"use client";

import Link from "next/link";
import qrcode from "qrcode-generator";
import { useEffect, useMemo, useState } from "react";
import { Asset } from "@/components/ui";
import { nasabahApi } from "./api";
import { depositActualWeight } from "./deposit-ui";
import { formatRupiah, formatWeight } from "./format";
import type { Deposit } from "./types";

const QR_SECONDS = 300;

const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

/** QR asli berisi token setoran; digambar sebagai satu path supaya tajam di layar HP. */
function QrCode({ value }: { value: string }) {
  const { path, count } = useMemo(() => {
    const code = qrcode(0, "M");
    code.addData(value);
    code.make();
    const size = code.getModuleCount();
    let modules = "";
    for (let row = 0; row < size; row += 1) {
      for (let column = 0; column < size; column += 1) {
        if (code.isDark(row, column)) modules += `M${column} ${row}h1v1h-1z`;
      }
    }
    return { path: modules, count: size };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${count} ${count}`}
      width={168}
      height={168}
      role="img"
      aria-label="QR verifikasi setoran"
      shapeRendering="crispEdges"
      className="bg-white"
    >
      <path d={path} fill="#111827" />
    </svg>
  );
}

/** Hasil timbang petugas + QR dinamis untuk dipindai petugas. Nilai di sini sementara, final setelah konfirmasi. */
export function HasilTimbang({ deposit }: { deposit: Deposit }) {
  const [left, setLeft] = useState(QR_SECONDS);
  const [qrToken, setQrToken] = useState(deposit.qrToken ?? deposit.code);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  async function reloadQr() {
    setRefreshing(true);
    try {
      const res = await nasabahApi.refreshQr(deposit.id);
      setQrToken(res.qrToken);
      setLeft(QR_SECONDS);
    } catch {
      setLeft(QR_SECONDS);
    } finally {
      setRefreshing(false);
    }
  }

  const total = deposit.items.reduce((sum, item) => sum + (item.finalValue ?? 0), 0);

  return (
    <div className="mx-auto flex w-full max-w-[430px] flex-1 flex-col bg-white shadow-sm">
      <header className="flex h-[107px] items-end gap-3 border-b-[0.5px] border-line px-5 pb-[15px]">
        <Link
          href="/nasabah/riwayat"
          aria-label="Kembali"
          className="block size-11 shrink-0 rounded-[15px] focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          <Asset src="/nasabah/hasil-back.svg" width={44} height={44} />
        </Link>
        <div className="flex flex-col leading-[1.4]">
          <h1 className="font-sans text-[18px] font-medium text-heading">Hasil Timbang</h1>
          <p className="text-[12px] font-bold text-green-dark-active">
            Menunggu konfirmasi petugas
          </p>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-[14px] bg-canvas px-5 pt-4 pb-4">
        <section
          aria-label="Hasil timbang petugas"
          className="flex flex-col gap-[11px] rounded-[22px] border border-line bg-white px-4 py-[14px]"
        >
          <h2 className="text-[14.5px] leading-[1.4] font-extrabold text-heading">
            Hasil Timbang Petugas
          </h2>
          <ul>
            {deposit.items.map((item) => (
              <li
                key={item.id}
                className="flex h-[54px] items-center justify-between border-b-[0.7px] border-[#edf0ee]"
              >
                <span className="flex flex-col">
                  <span className="text-[14px] font-bold text-heading">{item.categoryName}</span>
                  <span className="text-[12px] text-subtle">
                    {formatWeight(item.actualWeight ?? 0)} ×{" "}
                    {formatRupiah(item.unitPriceSnapshot ?? 0)}/kg
                  </span>
                </span>
                <span className="text-[15px] font-bold text-heading">
                  {formatRupiah(item.finalValue ?? 0)}
                </span>
              </li>
            ))}
            <li className="flex h-[46px] items-center justify-between">
              <span className="text-[14px] font-bold text-heading">
                Total sementara · {formatWeight(depositActualWeight(deposit))}
              </span>
              <span className="text-[23px] font-extrabold text-[#008535]">
                {formatRupiah(total)}
              </span>
            </li>
          </ul>
        </section>

        <section
          aria-label="Konfirmasi QR"
          className="flex flex-col items-center gap-1 rounded-[22px] border border-line bg-white px-4 pt-[21px] pb-[17px] text-center"
        >
          <h2 className="text-[15px] leading-[1.4] font-extrabold text-heading">
            Tunjukkan QR ke petugas
          </h2>
          <p className="text-[13px] leading-[1.4] text-subtle">
            Petugas memindai QR ini untuk memverifikasi setoranmu, lalu mengonfirmasi transaksi.
          </p>
          <div className="pt-[15px] pb-3">
            {left > 0 ? (
              <div className="relative flex h-[198px] w-[195px] items-center justify-center rounded-[18px] border-[1.5px] border-[#00c943] bg-white">
                <QrCode value={qrToken} />
              </div>
            ) : (
              <div className="flex h-[198px] w-[195px] flex-col items-center justify-center gap-3 rounded-[18px] border-[1.5px] border-dashed border-line-strong bg-canvas px-4">
                <p className="text-[13px] font-semibold text-heading">QR kedaluwarsa</p>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void reloadQr()}
                  className="h-11 rounded-full bg-primary px-5 text-[13px] font-bold text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-60"
                >
                  {refreshing ? "Memuat…" : "Muat Ulang QR"}
                </button>
              </div>
            )}
          </div>
          <p className="flex items-center gap-[6px] text-[12px] text-subtle" aria-live="off">
            <Asset src="/nasabah/hasil-clock.svg" width={13} height={13} />
            {left > 0 ? (
              <>
                Berlaku <span className="font-extrabold text-heading">{clock(left)}</span> lagi ·{" "}
                {deposit.code}
              </>
            ) : (
              <>Kedaluwarsa · {deposit.code}</>
            )}
          </p>
          <p className="rounded-md bg-canvas px-2.5 py-1 font-mono text-[11px] font-semibold text-heading">
            Kode cadangan: {qrToken}
          </p>
        </section>

        <div className="flex items-start gap-[10px] rounded-[15px] bg-info-bg px-[15px] py-3">
          <Asset
            src="/nasabah/hasil-info.svg"
            width={15}
            height={15}
            className="mt-[3px] shrink-0"
          />
          <p className="text-[12px] leading-[1.4] text-[#226399]">
            Periksa berat dan harga di atas. Jika tidak sesuai, sampaikan ke petugas sebelum
            dikonfirmasi.
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 flex h-[90px] items-center border-t-[0.5px] border-line bg-white px-5 pt-[14px] pb-[23px]">
        <Link
          href="/nasabah/riwayat"
          className="flex h-[53px] flex-1 items-center justify-center rounded-[28px] bg-primary font-sans text-[14px] font-semibold text-foreground shadow-[0_8px_14px_rgba(0,217,86,0.19)] hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          Lihat Status Setoran
        </Link>
      </div>
    </div>
  );
}
