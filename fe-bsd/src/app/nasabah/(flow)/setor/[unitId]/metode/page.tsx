"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Asset, Badge, EmptyState, StepActions, StepHeader, buttonClasses } from "@/components/ui";
import { saveDraft, useDraft } from "@/features/nasabah/draft";
import { usePrototype } from "@/features/nasabah/prototype-store";
import { StepNext, StepScreen } from "@/features/nasabah/step-screen";
import type { DepositMethod } from "@/features/nasabah/types";
import { cn } from "@/lib/cn";
import Link from "next/link";

function Feature({
  icon,
  label,
  className,
}: {
  icon: { src: string; w: number; h: number };
  label: string;
  className: string;
}) {
  return (
    <span
      className={`flex items-center gap-[6px] text-[12px] leading-[17px] font-medium ${className}`}
    >
      <Asset src={icon.src} width={icon.w} height={icon.h} />
      {label}
    </span>
  );
}

const PRESET_LOCATIONS = [
  {
    label: "Area Kampus Widyatama",
    address: "Jl. Cikutra No. 204A (Gerbang Kampus Universitas Widyatama), Bandung",
    lat: "-6.898120",
    lng: "107.643520",
  },
  {
    label: "Kosan Cikutra Barat",
    address: "Jl. Cikutra Barat Gg. Kosan Mahasiswa No. 12, Bandung",
    lat: "-6.895400",
    lng: "107.638900",
  },
];

function slotIso(offsetHours: number): string {
  return new Date(Date.now() + offsetHours * 60 * 60 * 1000).toISOString();
}

export default function MetodePage() {
  const { unitId } = useParams<{ unitId: string }>();
  const router = useRouter();
  const { units } = usePrototype();
  const { draft, ready } = useDraft();
  const unit = units.find((candidate) => candidate.id === unitId);

  const [method, setMethod] = useState<DepositMethod>(draft?.depositMethod ?? "pickup");
  const [pickupAddress, setPickupAddress] = useState(
    draft?.pickupAddress ?? PRESET_LOCATIONS[0].address,
  );
  const [pickupLatitude, setPickupLatitude] = useState(
    draft?.pickupLatitude ?? PRESET_LOCATIONS[0].lat,
  );
  const [pickupLongitude, setPickupLongitude] = useState(
    draft?.pickupLongitude ?? PRESET_LOCATIONS[0].lng,
  );
  const [pickupNotes, setPickupNotes] = useState(draft?.pickupNotes ?? "");
  const [scheduleChoice, setScheduleChoice] = useState<"segera" | "pagi" | "sore">("segera");
  const [error, setError] = useState<string | null>(null);

  if (!ready) return null;

  if (!draft || draft.unitId !== unitId) {
    return (
      <StepScreen>
        <StepHeader
          title="Pilih Metode Setor"
          step={4}
          totalSteps={5}
          backHref={`/nasabah/setor/${unitId}/berat`}
        />
        <EmptyState
          title="Belum ada data berat"
          description="Isi estimasi berat sampah lebih dulu."
          action={
            <Link href={`/nasabah/setor/${unitId}/berat`} className={buttonClasses({ size: "sm" })}>
              Isi berat
            </Link>
          }
        />
      </StepScreen>
    );
  }

  function handleUseGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("Geolokasi browser tidak tersedia; gunakan titik simulasi Cikutra.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickupLatitude(pos.coords.latitude.toFixed(6));
        setPickupLongitude(pos.coords.longitude.toFixed(6));
        setError(null);
      },
      () => {
        setError("Izin lokasi ditolak; memakai koordinat simulasi Cikutra.");
      },
    );
  }

  function handleNext() {
    if (!draft) return;
    if (method === "pickup" && pickupAddress.trim().length < 8) {
      setError("Isi alamat penjemputan minimal 8 karakter.");
      return;
    }

    const scheduledPickupAt =
      method === "pickup"
        ? scheduleChoice === "segera"
          ? slotIso(1)
          : scheduleChoice === "pagi"
            ? slotIso(14)
            : slotIso(20)
        : undefined;

    saveDraft({
      ...draft,
      depositMethod: method,
      pickupAddress: method === "pickup" ? pickupAddress.trim() : undefined,
      pickupLatitude: method === "pickup" ? pickupLatitude.trim() || undefined : undefined,
      pickupLongitude: method === "pickup" ? pickupLongitude.trim() || undefined : undefined,
      pickupNotes: method === "pickup" ? pickupNotes.trim() || undefined : undefined,
      scheduledPickupAt,
    });
    router.push("/nasabah/setor/ringkasan");
  }

  return (
    <StepScreen>
      <StepHeader
        title="Pilih Metode Setor"
        step={4}
        totalSteps={5}
        backHref={`/nasabah/setor/${unitId}/berat`}
      />
      <p className="text-[12px] leading-[17px] text-black/70">
        Pilih penjemputan langsung ke kos/rumah (On-Demand Pickup) atau antar sendiri ke unit.
      </p>

      <ul className="flex flex-col gap-[10px]">
        <li>
          <button
            type="button"
            aria-pressed={method === "pickup"}
            onClick={() => {
              setMethod("pickup");
              setError(null);
            }}
            className={cn(
              "relative flex min-h-[90px] w-full flex-col gap-[7px] rounded-[15px] bg-white px-[14px] py-[11px] text-left focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none",
              method === "pickup"
                ? "border-[1.5px] border-primary"
                : "border-[0.5px] border-black/50",
            )}
          >
            <div className="flex w-full items-center gap-[7px]">
              <span className="relative flex size-[25px] shrink-0 items-center justify-center rounded-[5px] bg-blue-light">
                <span className="relative block h-[17.6px] w-[14px]">
                  <Asset src="/nasabah/method-pin-b.svg" width={14.0833} height={17.6128} />
                  <Asset
                    src="/nasabah/method-pin-a.svg"
                    width={7.58333}
                    height={7.58333}
                    className="absolute top-[3.2px] left-[3.25px]"
                  />
                </span>
              </span>
              <p className="font-sans text-[12px] leading-[16.5px] font-semibold text-black">
                Jemput di Lokasi (On-Demand Pickup)
              </p>
              <Badge variant="info" className="ml-auto">
                Rp5rb–10rb
              </Badge>
            </div>
            <p className="pl-8 text-[12px] leading-[17px] text-black/70">
              Kurir menjemput langsung ke kosan/rumah (min. 5 kg, radius &lt;= 3 km dari unit) dengan live tracking status &amp; verifikasi QR.
            </p>
            <div className="flex flex-wrap gap-3 pl-8">
              <Feature
                icon={{ src: "/nasabah/method-clock.svg", w: 16, h: 16 }}
                label="Jadwal Fleksibel"
                className="text-blue-dark"
              />
              <Feature
                icon={{ src: "/nasabah/method-scales.svg", w: 17, h: 20 }}
                label="Timbang di Tempat"
                className="text-green-dark-active"
              />
            </div>
          </button>
        </li>
        <li>
          <button
            type="button"
            aria-pressed={method === "dropoff"}
            onClick={() => {
              setMethod("dropoff");
              setError(null);
            }}
            className={cn(
              "relative flex min-h-[90px] w-full flex-col gap-[7px] rounded-[15px] bg-white px-[14px] py-[11px] text-left focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none",
              method === "dropoff"
                ? "border-[1.5px] border-primary"
                : "border-[0.5px] border-black/50",
            )}
          >
            <div className="flex w-full items-center gap-[7px]">
              <span className="flex size-[25px] shrink-0 items-center justify-center rounded-[5px] bg-green-light">
                <Asset src="/nasabah/method-person-a.svg" width={15.1667} height={18.4959} />
              </span>
              <p className="font-sans text-[12px] leading-[16.5px] font-semibold text-black">
                Antar Sendiri (Drop-Off)
              </p>
              <Badge variant="success" className="ml-auto">
                Gratis Rp0
              </Badge>
            </div>
            <p className="pl-8 text-[12px] leading-[17px] text-black/70">
              Bawa dan setorkan sampah langsung ke {unit?.name ?? "unit Eco Trade"} terdekat.
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 pl-8">
              <Feature
                icon={{ src: "/nasabah/method-bolt.svg", w: 14.2605, h: 20.647 }}
                label="Proses Cepat"
                className="text-green-dark-active"
              />
              <span className="text-[12px] leading-[17px] text-black/70">
                Buka: {unit?.shortHours.includes("besok") ? unit.hours : (unit?.shortHours ?? "-")}{" "}
                WIB
              </span>
            </div>
          </button>
        </li>
      </ul>

      {method === "pickup" ? (
        <section
          aria-label="Detail penjemputan"
          className="flex flex-col gap-3 rounded-[16px] border border-line bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-bold text-heading">Lokasi &amp; Jadwal Jemput</h2>
            <span className="rounded-full bg-blue-light px-2.5 py-0.5 text-[11px] font-semibold text-blue-dark">
              Peta Simulasi
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESET_LOCATIONS.map((loc) => (
              <button
                key={loc.label}
                type="button"
                onClick={() => {
                  setPickupAddress(loc.address);
                  setPickupLatitude(loc.lat);
                  setPickupLongitude(loc.lng);
                  setError(null);
                }}
                className="rounded-full border border-line bg-canvas px-3 py-1.5 text-[12px] font-semibold text-heading hover:border-primary"
              >
                {loc.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleUseGps}
              className="rounded-full border border-accent bg-blue-light px-3 py-1.5 text-[12px] font-semibold text-blue-dark"
            >
              Gunakan GPS Perangkat
            </button>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="pickupAddress" className="text-[12px] font-semibold text-heading">
              Alamat lengkap kos / rumah
            </label>
            <textarea
              id="pickupAddress"
              rows={2}
              value={pickupAddress}
              onChange={(event) => {
                setPickupAddress(event.target.value);
                setError(null);
              }}
              placeholder="Contoh: Jl. Cikutra Barat No. 12, Kamar 4"
              className="w-full rounded-[12px] border border-line bg-surface px-3 py-2 text-[13px] text-heading focus:border-accent focus:ring-2 focus:ring-accent/25 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="pickupLat" className="text-[11px] font-semibold text-subtle">
                Latitude (Simulasi)
              </label>
              <input
                id="pickupLat"
                type="text"
                value={pickupLatitude}
                onChange={(event) => setPickupLatitude(event.target.value)}
                className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12px] text-heading"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="pickupLng" className="text-[11px] font-semibold text-subtle">
                Longitude (Simulasi)
              </label>
              <input
                id="pickupLng"
                type="text"
                value={pickupLongitude}
                onChange={(event) => setPickupLongitude(event.target.value)}
                className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12px] text-heading"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-[12px] font-semibold text-heading">Jadwal penjemputan</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "segera", label: "Segera (~1 jam)" },
                  { id: "pagi", label: "Besok Pagi" },
                  { id: "sore", label: "Besok Sore" },
                ] as const
              ).map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  aria-pressed={scheduleChoice === slot.id}
                  onClick={() => setScheduleChoice(slot.id)}
                  className={cn(
                    "rounded-[10px] border px-2 py-2 text-[12px] font-semibold",
                    scheduleChoice === slot.id
                      ? "border-primary bg-green-light text-green-dark-active"
                      : "border-line bg-white text-heading",
                  )}
                >
                  {slot.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="pickupNotes" className="text-[12px] font-semibold text-heading">
              Catatan untuk kurir (opsional)
            </label>
            <input
              id="pickupNotes"
              type="text"
              value={pickupNotes}
              onChange={(event) => setPickupNotes(event.target.value)}
              placeholder="Contoh: Titip di pos satpam / pagar hijau"
              className="rounded-[12px] border border-line bg-surface px-3 py-2 text-[13px] text-heading focus:border-accent focus:ring-2 focus:ring-accent/25 focus:outline-none"
            />
          </div>

          <p className="rounded-[10px] bg-info-bg px-3 py-2 text-[12px] text-info-body">
            Ongkos layanan jemput Rp5.000–Rp10.000 dihitung otomatis di server berdasarkan jarak
            ke unit tujuan.
          </p>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="text-[12px] font-semibold text-danger">
          {error}
        </p>
      ) : null}

      <StepActions>
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] leading-[17px] text-black/70">
            Metode:{" "}
            <span className="font-semibold text-black">
              {method === "pickup" ? "Jemput di Lokasi" : "Antar Sendiri"}
            </span>
          </p>
          <span className="text-[12px] font-semibold text-green-dark-active">
            {method === "pickup" ? "Est. Fee Rp5rb–10rb" : "Gratis Rp0"}
          </span>
        </div>
        <StepNext onClick={handleNext}>Lanjut Konfirmasi</StepNext>
      </StepActions>
    </StepScreen>
  );
}
