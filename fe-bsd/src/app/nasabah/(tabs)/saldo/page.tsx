"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Asset, Button, EmptyState, ErrorState, Input, LoadingState } from "@/components/ui";
import { fieldErrors, type FieldErrors } from "@/features/auth/schemas";
import type { WithdrawalChannel } from "@/features/nasabah/api";
import {
  GroupLabel,
  depositActualWeight,
  depositTitle,
  isToday,
} from "@/features/nasabah/deposit-ui";
import {
  formatDayMonth,
  formatMonthYear,
  formatRupiah,
  formatWeight,
} from "@/features/nasabah/format";
import { usePrototype } from "@/features/nasabah/prototype-store";
import { newIdempotencyKey, userMessage } from "@/lib/api";
import { OFFLINE_MESSAGE } from "@/lib/use-online";

const channelOptions: { value: WithdrawalChannel; label: string }[] = [
  { value: "gopay", label: "GoPay" },
  { value: "ovo", label: "OVO" },
  { value: "shopeepay", label: "ShopeePay" },
  { value: "bank_transfer", label: "Rekening bank" },
];

const withdrawalSchema = z.object({
  amount: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Nominal harus angka positif (maksimal 2 desimal).")
    .refine((value) => Number(value) >= 10000, "Minimal pencairan Rp10.000."),
  channel: z.enum(["gopay", "ovo", "shopeepay", "bank_transfer"]),
  accountNumber: z
    .string()
    .trim()
    .min(6, "Nomor akun/rekening minimal 6 karakter.")
    .max(60, "Nomor akun/rekening maksimal 60 karakter."),
  accountName: z
    .string()
    .trim()
    .min(2, "Nama pemilik akun minimal 2 karakter.")
    .max(120, "Nama pemilik akun maksimal 120 karakter."),
});

const referralSchema = z.object({
  referralCode: z
    .string()
    .trim()
    .min(4, "Kode referral minimal 4 karakter.")
    .max(20, "Kode referral maksimal 20 karakter."),
});

type Action = "withdraw" | "welcome" | "referral";

export default function SaldoPage() {
  const {
    deposits,
    saldo,
    withdrawalData,
    withdraw,
    claimWelcomeBonus,
    claimReferral,
    isLoading,
    error,
    reload,
  } = usePrototype();

  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<WithdrawalChannel>("gopay");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  // Kunci dibuat di event handler (bukan saat prerender) dan dipakai ulang saat retry.
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const done = deposits
    .filter((deposit) => deposit.status === "selesai")
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  // Kelompokkan: "Hari ini", lalu per bulan.
  const groups: { label: string; items: typeof done }[] = [];
  for (const deposit of done) {
    const label = isToday(deposit.submittedAt)
      ? "HARI INI · 25 OKT 2026"
      : formatMonthYear(deposit.submittedAt);
    const group = groups.find((entry) => entry.label === label);
    if (group) group.items.push(deposit);
    else groups.push({ label, items: [deposit] });
  }

  function guardOnline(): boolean {
    if (navigator.onLine) return true;
    setFormError(OFFLINE_MESSAGE);
    return false;
  }

  async function handleWithdraw(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const parsed = withdrawalSchema.safeParse({ amount, channel, accountNumber, accountName });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    if (!guardOnline()) return;

    const key = idempotencyKey || newIdempotencyKey();
    setIdempotencyKey(key);
    setAction("withdraw");
    try {
      await withdraw({ ...parsed.data, idempotencyKey: key });
      setAmount("");
      setAccountNumber("");
      setAccountName("");
      setIdempotencyKey("");
    } catch (cause) {
      setFormError(userMessage(cause));
    } finally {
      setAction(null);
    }
  }

  async function handleWelcome() {
    setFormError(null);
    if (!guardOnline()) return;
    setAction("welcome");
    try {
      await claimWelcomeBonus();
    } catch (cause) {
      setFormError(userMessage(cause));
    } finally {
      setAction(null);
    }
  }

  async function handleReferral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const parsed = referralSchema.safeParse({ referralCode });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    if (!guardOnline()) return;

    setAction("referral");
    try {
      await claimReferral(parsed.data.referralCode.toUpperCase());
      setReferralCode("");
    } catch (cause) {
      setFormError(userMessage(cause));
    } finally {
      setAction(null);
    }
  }

  const promo = withdrawalData?.promo;
  const busy = action !== null;

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <header className="h-[154px] bg-white px-5 pt-[50px]">
        <h1 className="text-[22px] leading-[28px] font-bold text-heading">Saldo Insentif</h1>
        <p className="text-[12px] leading-[16px] text-[#64766d]">
          Dapat dicairkan ke e-wallet atau rekening (simulasi)
        </p>
      </header>

      <div className="-mt-[42px] flex flex-col gap-4 px-5">
        {isLoading ? (
          <LoadingState label="Memuat saldo…" />
        ) : error && !withdrawalData ? (
          <ErrorState description={error} onRetry={reload} />
        ) : (
          <>
            <section
              aria-label="Saldo tersedia"
              className="flex flex-col gap-[21px] rounded-[20px] bg-primary px-[21px] pt-5 pb-[19px] text-foreground shadow-[0_4px_4px_rgba(0,107,44,0.25)]"
            >
              <div className="flex flex-col gap-[18px] font-sans">
                <p className="flex items-center gap-[6px] text-[12px] leading-[16px] font-medium">
                  <Asset src="/nasabah/icon-wallet-sm.svg" width={14.25} height={13.5} />
                  Saldo Tersedia
                </p>
                <div className="flex flex-col gap-[10px]">
                  <p className="text-[12px] leading-[16px] font-medium">
                    Termasuk promo, dikurangi pencairan
                  </p>
                  <p className="text-[25px] leading-[30px] font-bold">{formatRupiah(saldo)}</p>
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <Asset src="/nasabah/line-card.svg" width={298.5} height={0.5} className="w-full" />
                <p className="flex items-center gap-[6px] font-jakarta text-[12px] leading-[18px]">
                  <Asset src="/nasabah/icon-leaf-sm.svg" width={11.33} height={11.33} />
                  Payment Gateway masih simulasi; saldo dihitung server
                </p>
              </div>
            </section>

            {withdrawalData ? (
              <>
                <section
                  aria-label="Promo"
                  className="flex flex-col gap-3 rounded-[16px] border border-line bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[14px] font-bold text-heading">Promo &amp; Referral</h2>
                    <span className="rounded-full bg-blue-light px-2.5 py-0.5 text-[11px] font-semibold text-blue-dark">
                      Simulasi
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[12px] text-subtle">
                      Bonus Saldo Awal {formatRupiah(Number(promo?.welcomeBonusAmount ?? 0))}
                      {promo && !promo.welcomeClaimed
                        ? ` · sisa kuota ${promo.welcomeRemainingSlots}`
                        : ""}
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || promo?.welcomeClaimed || promo?.welcomeRemainingSlots === 0}
                      isLoading={action === "welcome"}
                      loadingText="Mengklaim…"
                      onClick={handleWelcome}
                    >
                      {promo?.welcomeClaimed
                        ? "Sudah diklaim"
                        : promo?.welcomeRemainingSlots === 0
                          ? "Kuota habis"
                          : "Klaim"}
                    </Button>
                  </div>
                  <p className="text-[12px] text-subtle">
                    Kode referral kamu: {withdrawalData.referralCode ?? "belum tersedia"}
                  </p>
                  {promo?.referralClaimed ? (
                    <p className="text-[12px] font-semibold text-green-dark-active">
                      Bonus referral sudah diklaim.
                    </p>
                  ) : (
                    <form onSubmit={handleReferral} noValidate className="flex flex-col gap-2">
                      <Input
                        name="referralCode"
                        label="Kode referral teman"
                        required
                        value={referralCode}
                        onChange={(event) => setReferralCode(event.target.value)}
                        error={errors.referralCode}
                        disabled={busy}
                        hint="Bonus referral Rp5.000 untuk pengguna baru."
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        isLoading={action === "referral"}
                        loadingText="Mengklaim…"
                      >
                        Klaim Bonus Referral
                      </Button>
                    </form>
                  )}
                </section>

                <section
                  aria-label="Cairkan saldo"
                  className="flex flex-col gap-3 rounded-[16px] border border-line bg-white p-4"
                >
                  <h2 className="text-[14px] font-bold text-heading">Cairkan Saldo</h2>
                  <form onSubmit={handleWithdraw} noValidate className="flex flex-col gap-3">
                    <Input
                      name="amount"
                      label="Nominal penarikan"
                      type="number"
                      inputMode="decimal"
                      min={10000}
                      step="0.01"
                      required
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      error={errors.amount}
                      disabled={busy}
                      hint="Minimal Rp10.000. Nominal final diverifikasi server."
                    />
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="channel" className="text-body-sm font-semibold text-foreground">
                        Kanal pencairan*
                      </label>
                      <select
                        id="channel"
                        name="channel"
                        value={channel}
                        onChange={(event) => setChannel(event.target.value as WithdrawalChannel)}
                        disabled={busy}
                        className="block min-h-11 w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-body text-foreground focus:ring-2 focus:outline-none"
                      >
                        {channelOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Input
                      name="accountNumber"
                      label="Nomor e-wallet / rekening"
                      required
                      value={accountNumber}
                      onChange={(event) => setAccountNumber(event.target.value)}
                      error={errors.accountNumber}
                      disabled={busy}
                    />
                    <Input
                      name="accountName"
                      label="Nama pemilik akun"
                      required
                      value={accountName}
                      onChange={(event) => setAccountName(event.target.value)}
                      error={errors.accountName}
                      disabled={busy}
                    />
                    <Button
                      type="submit"
                      disabled={busy || saldo < 10000}
                      isLoading={action === "withdraw"}
                      loadingText="Memproses…"
                    >
                      Tarik Saldo
                    </Button>
                  </form>
                </section>

                <section
                  aria-label="Riwayat pencairan"
                  className="flex flex-col gap-3 rounded-[16px] border border-line bg-white p-4"
                >
                  <h2 className="text-[14px] font-bold text-heading">Riwayat Pencairan</h2>
                  {withdrawalData.withdrawals.length === 0 ? (
                    <EmptyState
                      title="Belum ada pencairan"
                      description="Penarikan saldo yang berhasil akan muncul di sini."
                    />
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {withdrawalData.withdrawals.map((withdrawal) => (
                        <li
                          key={withdrawal.id}
                          className="flex items-center justify-between gap-3 rounded-lg bg-mist px-3 py-2"
                        >
                          <span className="flex flex-col">
                            <span className="text-[13px] font-semibold text-heading">
                              {formatRupiah(Number(withdrawal.amount))}
                            </span>
                            <span className="text-[11px] text-subtle">
                              {channelOptions.find((option) => option.value === withdrawal.channel)?.label ??
                                withdrawal.channel}{" "}
                              · {formatDayMonth(withdrawal.createdAt)}
                            </span>
                          </span>
                          <span className="text-[11px] font-semibold text-green-dark-active">
                            {withdrawal.status === "success" ? "Berhasil" : withdrawal.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            ) : (
              <ErrorState
                title="Pencairan belum tersedia"
                description="Data saldo tidak dapat dimuat. Coba lagi setelah koneksi pulih."
                onRetry={reload}
              />
            )}

            {formError ? (
              <p role="alert" className="text-[12px] font-semibold text-danger-dark">
                {formError}
              </p>
            ) : null}
          </>
        )}

        {groups.length === 0 ? (
          <EmptyState
            title="Belum ada saldo"
            description="Saldo muncul setelah petugas mengonfirmasi setoran pertamamu."
          />
        ) : (
          groups.map((group) => (
            <section key={group.label} className="flex flex-col gap-[10px]">
              <GroupLabel>{group.label}</GroupLabel>
              <ul className="flex flex-col gap-[10px]">
                {group.items.map((deposit) => (
                  <li key={deposit.id}>
                    <Link
                      href={`/nasabah/setoran/${deposit.id}`}
                      className="flex min-h-[74px] items-center gap-3 rounded-[16px] border border-line bg-white px-[15px] py-[10px] focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                    >
                      <Asset
                        src="/nasabah/status-selesai.svg"
                        width={44}
                        height={44}
                        className="shrink-0"
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                        <span className="text-[14px] leading-[18px] font-semibold text-heading">
                          {depositTitle(deposit)}
                        </span>
                        <span className="text-[12px] leading-[17px] text-subtle">
                          {[
                            isToday(deposit.submittedAt)
                              ? null
                              : formatDayMonth(deposit.submittedAt),
                            deposit.unitName,
                            formatWeight(depositActualWeight(deposit)),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-[3px]">
                        <span className="text-[14px] leading-[15px] font-bold text-green-dark-hover">
                          {formatRupiah(deposit.finalTotal ?? 0)}
                        </span>
                        <span className="flex h-[19px] items-center rounded-full bg-open-bg px-[9px] text-[12px] font-semibold text-green-dark-active">
                          Selesai
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
        <p className="pb-4 text-center text-[12px] font-bold text-black/60">
          Data contoh (simulasi)
        </p>
      </div>
    </div>
  );
}
