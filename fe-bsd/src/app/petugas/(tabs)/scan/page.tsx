"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Asset } from "@/components/ui";
import { userMessage } from "@/lib/api";
import { petugasApi, toPetugasDeposit } from "@/features/petugas/api";
import { useQrScanner } from "@/features/petugas/use-qr-scanner";

/** Scan QR nasabah untuk membuka pengajuannya; kode cadangan dipakai bila kamera gagal. */
export default function ScanPage() {
  const router = useRouter();
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);

  async function handleToken(raw: string) {
    const token = raw.trim();
    if (!token || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Ambil antrean terbaru: token bisa saja baru dimuat ulang nasabah.
      const fresh = (await petugasApi.deposits()).map(toPetugasDeposit);
      const target = fresh.find((deposit) => deposit.qrToken === token || deposit.code === token);
      if (!target) {
        setError("QR tidak dikenali. Pastikan nasabah mengajukan setoran ke unit Anda.");
        return;
      }
      if (target.status === "selesai" || target.status === "dibatalkan") {
        setError(`Pengajuan ${target.code} sudah selesai diproses.`);
        return;
      }

      await petugasApi.verifyQr(target.id, token);
      if (target.status === "menunggu") {
        router.push(`/petugas/pengajuan/${target.id}`);
        return;
      }
      const weighed = target.items.every((item) => item.actualWeight !== undefined);
      router.push(`/petugas/pengajuan/${target.id}/${weighed ? "konfirmasi" : "timbang"}`);
    } catch (cause) {
      setError(userMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const scanner = useQrScanner((value) => void handleToken(value), video);
  const message = error ?? scanner.error;

  return (
    <div className="mx-auto w-full max-w-[430px] px-5 pt-[50px] pb-8 lg:max-w-[720px]">
      <h1 className="text-[22px] leading-[28px] font-bold text-heading">Scan QR Nasabah</h1>
      <p className="text-[12px] leading-[16px] text-subtle">
        Pindai QR dari layar nasabah untuk membuka pengajuan setorannya.
      </p>

      <section
        aria-label="Kamera pemindai"
        className="mt-5 flex flex-col items-center gap-3 rounded-[22px] border border-line bg-white px-5 py-6 text-center"
      >
        {scanner.open ? (
          <video
            ref={setVideo}
            playsInline
            muted
            aria-label="Pratinjau kamera pemindai QR"
            className="h-[240px] w-[240px] rounded-[18px] border-[1.5px] border-accent bg-black object-cover"
          />
        ) : (
          <div className="flex h-[240px] w-[240px] flex-col items-center justify-center gap-2 rounded-[18px] border-[1.5px] border-dashed border-line-strong bg-canvas">
            <Asset src="/petugas/nav-scan.svg" width={56} height={56} />
            <p className="text-[12px] text-subtle">Kamera belum aktif</p>
          </div>
        )}
        {scanner.open ? (
          <button
            type="button"
            onClick={scanner.stop}
            className="min-h-11 rounded-full border border-line px-4 text-[12px] font-semibold text-heading focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            Tutup kamera
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setError(null);
              scanner.start();
            }}
            className="flex h-[53px] w-full items-center justify-center rounded-full bg-primary text-[14px] font-semibold text-foreground hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-60"
          >
            {busy ? "Memverifikasi…" : "Pindai QR"}
          </button>
        )}
        {message ? (
          <p role="alert" className="text-[12px] font-semibold text-danger">
            {message}
          </p>
        ) : null}
      </section>

      <section aria-label="Kode cadangan" className="mt-4 rounded-[22px] border border-line bg-white px-5 py-4">
        <p className="text-[12px] text-subtle">
          Kamera bermasalah? Ketik kode cadangan dari layar nasabah.
        </p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void handleToken(manual);
          }}
        >
          <input
            type="text"
            value={manual}
            onChange={(event) => {
              setManual(event.target.value);
              setError(null);
            }}
            aria-label="Kode cadangan QR"
            placeholder="Mis. BSDQR-1234ABCD5678EF90"
            className="min-w-0 flex-1 rounded-[12px] border border-line bg-canvas px-3 py-2 text-center font-mono text-[12px] text-heading"
          />
          <button
            type="submit"
            disabled={!manual.trim() || busy}
            className="shrink-0 rounded-[12px] bg-primary px-3 text-[12px] font-semibold text-foreground disabled:opacity-50"
          >
            Verifikasi
          </button>
        </form>
      </section>

      <p className="mt-4 text-center text-[12px] text-subtle">
        Belum ada QR?{" "}
        <Link href="/petugas/antrean" className="font-semibold text-blue-dark">
          Buka antrean
        </Link>
        .
      </p>
    </div>
  );
}
