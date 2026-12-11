"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSessionUser } from "@/lib/auth";
import { userMessage } from "@/lib/api";
import {
  nasabahApi,
  resolvePrice,
  toCategory,
  toDeposit,
  toUnit,
  type ApiPrice,
  type ApiWithdrawalSummary,
  type WithdrawalInput,
} from "./api";
import { formatRupiah } from "./format";
import { profile as seedProfile } from "./mock-data";
import type {
  BankUnit,
  Deposit,
  DepositDraft,
  DepositStatus,
  NasabahProfile,
  WasteCategory,
} from "./types";

/**
 * Sumber data tunggal layar nasabah. Isi asli dari be-bsd; nama file dipertahankan
 * agar impor lama tidak perlu diubah. Profil masih data simulasi sampai BSD-35.
 */
interface NasabahContextValue {
  deposits: Deposit[];
  /** Saldo tersedia dari be-bsd: net transaksi + promo − penarikan. */
  saldo: number;
  withdrawalData: ApiWithdrawalSummary | null;
  withdraw: (input: WithdrawalInput) => Promise<void>;
  claimWelcomeBonus: () => Promise<void>;
  claimReferral: (referralCode: string) => Promise<void>;
  profile: NasabahProfile;
  units: BankUnit[];
  categories: WasteCategory[];
  /** Kategori beserta harga yang berlaku di unit tersebut (unit menimpa global). */
  categoriesForUnit: (unitId: string) => WasteCategory[];
  submitDeposit: (draft: DepositDraft, idempotencyKey?: string) => Promise<Deposit>;
  cancelDeposit: (id: string, reason: string) => Promise<void>;
  updateProfile: (profile: NasabahProfile) => Promise<void>;
  reload: () => void;
  isLoading: boolean;
  error: string | null;
}

const NasabahContext = createContext<NasabahContextValue | null>(null);

export function PrototypeProvider({ children }: { children: ReactNode }) {
  const [units, setUnits] = useState<BankUnit[]>([]);
  const [categories, setCategories] = useState<WasteCategory[]>([]);
  const [prices, setPrices] = useState<ApiPrice[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [saldo, setSaldo] = useState(0);
  const [withdrawalData, setWithdrawalData] = useState<ApiWithdrawalSummary | null>(null);
  const [profile, setProfile] = useState<NasabahProfile>(seedProfile);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [incentiveToast, setIncentiveToast] = useState<number | null>(null);
  const knownStatuses = useRef<Map<string, DepositStatus> | null>(null);

  /**
   * `silent` dipakai penyegaran berkala: data lama tetap tampil, kegagalan jaringan
   * tidak mengubah layar jadi error.
   */
  const load = useCallback(async (silent = false) => {
    try {
      const [rawUnits, rawCategories, rawPrices, rawDeposits, transactions, withdrawals] =
        await Promise.all([
          nasabahApi.units(),
          nasabahApi.categories(),
          nasabahApi.prices(),
          nasabahApi.deposits(),
          nasabahApi.transactions(),
          nasabahApi.withdrawals(),
        ]);

      const activePrices = rawPrices.filter((price) => price.status === "active");
      const activeCategories = rawCategories.filter((category) => category.status === "active");
      const hasPrice = (unitId: string, categoryId: string) =>
        resolvePrice(activePrices, categoryId, unitId) !== undefined;

      setPrices(activePrices);
      setCategories(
        activeCategories.map((category) =>
          toCategory(category, resolvePrice(activePrices, category.id)),
        ),
      );
      setUnits(
        rawUnits
          .filter((unit) => unit.publicationStatus === "published")
          .map((unit) =>
            toUnit(
              unit,
              activeCategories
                .filter((category) => hasPrice(unit.id, category.id))
                .map((category) => category.id),
            ),
          ),
      );

      const byDeposit = new Map(
        transactions.map((transaction) => [transaction.depositId, transaction]),
      );
      const nextDeposits = rawDeposits.map((deposit) =>
        toDeposit(deposit, byDeposit.get(deposit.id)),
      );
      // Notifikasi poin saat status berubah jadi selesai; muat pertama tidak memicu toast.
      const previousStatuses = knownStatuses.current;
      knownStatuses.current = new Map(
        nextDeposits.map((deposit) => [deposit.id, deposit.status]),
      );
      const justFinished = previousStatuses
        ? nextDeposits.find(
            (deposit) =>
              deposit.status === "selesai" && previousStatuses.get(deposit.id) !== "selesai",
          )
        : undefined;
      setDeposits(nextDeposits);
      if (justFinished) {
        setIncentiveToast(justFinished.finalTotal ?? 0);
      }
      setSaldo(Number(withdrawals.saldo));
      setWithdrawalData(withdrawals);
      setError(null);

      // Identitas dari sesi; dibaca di sini (setelah hidrasi) agar markup server dan klien sama.
      const user = getSessionUser();
      if (user) setProfile((current) => ({ ...current, name: user.name, email: user.email }));
    } catch (cause) {
      if (!silent) setError(userMessage(cause));
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat data API; semua setState terjadi setelah await
    void load();
  }, [load]);

  // Saldo/riwayat ikut berubah saat petugas mengonfirmasi; cukup polling 5 detik, tanpa dependency baru.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (incentiveToast === null) return;
    const timer = setTimeout(() => setIncentiveToast(null), 6000);
    return () => clearTimeout(timer);
  }, [incentiveToast]);

  const categoriesForUnit = useCallback(
    (unitId: string) =>
      categories.flatMap((category) => {
        const price = resolvePrice(prices, category.id, unitId);
        return price ? [{ ...category, pricePerKg: Number(price.pricePerKg) }] : [];
      }),
    [categories, prices],
  );

  const submitDeposit = useCallback(async (draft: DepositDraft, idempotencyKey?: string) => {
    const created = toDeposit(await nasabahApi.createDeposit(draft, idempotencyKey));
    setDeposits((current) => [created, ...current]);
    return created;
  }, []);

  const cancelDeposit = useCallback(async (id: string, reason: string) => {
    const updated = toDeposit(await nasabahApi.cancelDeposit(id, reason));
    setDeposits((current) => current.map((deposit) => (deposit.id === id ? updated : deposit)));
  }, []);

  const withdraw = useCallback(
    async (input: WithdrawalInput) => {
      await nasabahApi.createWithdrawal(input);
      await load();
    },
    [load],
  );

  const claimWelcomeBonus = useCallback(async () => {
    await nasabahApi.claimWelcomeBonus();
    await load();
  }, [load]);

  const claimReferral = useCallback(
    async (referralCode: string) => {
      await nasabahApi.claimReferral(referralCode);
      await load();
    },
    [load],
  );

  const updateProfile = useCallback(async (nextProfile: NasabahProfile) => {
    // shortcut: belum ada API profil nasabah (BSD-35); perubahan hanya bertahan di sesi ini.
    setProfile(nextProfile);
  }, []);

  const value = useMemo<NasabahContextValue>(
    () => ({
      deposits,
      saldo,
      withdrawalData,
      withdraw,
      claimWelcomeBonus,
      claimReferral,
      profile,
      units,
      categories,
      categoriesForUnit,
      submitDeposit,
      cancelDeposit,
      updateProfile,
      reload: () => {
        setIsLoading(true);
        setError(null);
        void load();
      },
      isLoading,
      error,
    }),
    [
      deposits,
      saldo,
      withdrawalData,
      withdraw,
      claimWelcomeBonus,
      claimReferral,
      profile,
      units,
      categories,
      categoriesForUnit,
      submitDeposit,
      cancelDeposit,
      updateProfile,
      load,
      isLoading,
      error,
    ],
  );

  return (
    <NasabahContext.Provider value={value}>
      {children}
      {incentiveToast !== null ? (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-heading px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg"
        >
          Poin insentif masuk · {formatRupiah(incentiveToast)}
        </div>
      ) : null}
    </NasabahContext.Provider>
  );
}

export function usePrototype(): NasabahContextValue {
  const context = useContext(NasabahContext);

  if (!context) {
    throw new Error("usePrototype harus dipakai di dalam PrototypeProvider.");
  }

  return context;
}
