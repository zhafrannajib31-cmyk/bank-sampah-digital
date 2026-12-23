"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui";
import { Asset } from "@/components/ui/asset";
import {
  adminMisApi,
  type MisProfitSummary,
  type MisStockSummary,
  type MisTrendSummary,
} from "@/features/admin/mis-api";
import { formatRupiah, formatWeight } from "@/features/nasabah/format";
import { userMessage } from "@/lib/api";

interface MisData {
  stock: MisStockSummary;
  trends: MisTrendSummary;
  profit: MisProfitSummary;
}

type IconName = "dashboard" | "master" | "reports" | "accounts" | "search" | "bell" | "help" | "chevron" | "cart" | "users" | "box" | "money" | "settings" | "logout" | "sort";

const navigation: { label: string; icon: IconName; href: string; active?: boolean }[] = [
  { label: "Dashboard", icon: "dashboard", href: "/admin", active: true },
  { label: "Data Master", icon: "master", href: "/admin/data-master" },
  { label: "Laporan", icon: "reports", href: "/admin/reports" },
  { label: "Pengelolaan Akun", icon: "accounts", href: "/admin/accounts" },
];

const iconPaths: Record<IconName, React.ReactNode> = {
  dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.2" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.2" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.2" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.2" /></>,
  master: <><ellipse cx="12" cy="5" rx="7.5" ry="3" /><path d="M4.5 5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V5M4.5 11v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" /></>,
  reports: <><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M7.5 16v-4m4 4V8m4 8v-6" /></>,
  accounts: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="3.5" /><path d="M17 11a3.5 3.5 0 0 0 0-7m4 16v-1.5a4 4 0 0 0-3-3.87" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4.2 4.2" /></>,
  bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.7 9a2.4 2.4 0 1 1 4.3 1.5c-1.2 1.2-2 1.4-2 3m0 3h.01" /></>,
  chevron: <path d="m7 10 5 5 5-5" />,
  cart: <><path d="M3 4h2l2.1 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L20 8H6" /><circle cx="9.5" cy="20" r="1" /><circle cx="17" cy="20" r="1" /></>,
  users: <><circle cx="9" cy="8" r="3.3" /><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1m1-14a3.3 3.3 0 0 1 0 6m2 2a4 4 0 0 1 3 4v1" /></>,
  box: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v9m-4-16 8 4.5v9" /></>,
  money: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5c-.6-.8-1.6-1.2-3-1.2-1.7 0-2.8.8-2.8 2s1 1.8 2.8 2.2 2.8 1 2.8 2.2-1.1 2-2.8 2-2.7-.5-3.4-1.4M12.5 5.5v13" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.2 1-.9 1.6-1.5-.5a7.8 7.8 0 0 1-1.6.9l-.3 1.6h-1.9l-.3-1.6a7.8 7.8 0 0 1-1.7-.9l-1.5.5-.9-1.6 1.2-1a7.1 7.1 0 0 1 0-1.9l-1.2-1 .9-1.6 1.5.5a7.8 7.8 0 0 1 1.7-.9l.3-1.6h1.9l.3 1.6a7.8 7.8 0 0 1 1.6.9l1.5-.5.9 1.6-1.2 1a7.1 7.1 0 0 1 0 1.8Z" /></>,
  logout: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  sort: <><path d="M4 7h16M7 12h10m-7 5h4" /><path d="m18 4 2 3-2 3" /></>,
};

function AdminIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{iconPaths[name]}</svg>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(new Date(value));
}

function compactRupiah(value: number) {
  if (value >= 1_000_000) return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value / 1_000_000)} jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} rb`;
  return `${Math.round(value)}`;
}

function MetricCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: IconName;
}) {
  return (
    <Card className="rounded-[20px] border-0 bg-white shadow-none">
      <CardContent className="flex min-h-[160px] flex-col justify-between p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[13px] font-medium text-[#696969]">{label}</p>
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f5f5f5] text-[#333]">
            <AdminIcon name={icon} size={19} />
          </span>
        </div>
        <div>
          <p className="break-words text-[29px] font-bold leading-tight tracking-[-1px] text-[#1d1d1d]">{value}</p>
          <p className="mt-2 text-[11px] text-[#6d6d6d]">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminHomePage() {
  const [data, setData] = useState<MisData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"weight" | "count" | "name">("weight");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const [stock, trends, profit] = await Promise.all([
          adminMisApi.stock(controller.signal),
          adminMisApi.trends(controller.signal),
          adminMisApi.profit(controller.signal),
        ]);
        if (active) setData({ stock, trends, profit });
      } catch (cause) {
        if (active) setError(userMessage(cause));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  }, []);
  const categories = useMemo(() => {
    const filtered = data?.trends.items.filter((item) => item.name.toLowerCase().includes(search.trim().toLowerCase())) ?? [];
    return [...filtered].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name, "id");
      return sortBy === "count" ? b.count - a.count : Number(b.totalKg) - Number(a.totalKg);
    });
  }, [data, search, sortBy]);
  const simulated = !data || data.stock.isSimulated || data.trends.isSimulated || data.profit.isSimulated;
  const completedCount = data?.trends.items.reduce((sum, item) => sum + item.count, 0) ?? 0;
  const peak = Math.max(...(data?.trends.items.map((item) => Number(item.totalKg)) ?? [0]), 1);
  const incomeParts = data ? [
    { label: "Penjualan", value: Number(data.profit.revenue), type: "income" as const },
    { label: "Margin", value: Number(data.profit.margin), type: "income" as const },
    { label: "Fee jemput", value: Number(data.profit.pickupFeeIncome), type: "income" as const },
    { label: "Promo", value: Number(data.profit.promoCost), type: "cost" as const },
  ] : [];
  const incomePeak = Math.max(...incomeParts.map((item) => item.value), 1);

  return (
    <main className="min-h-dvh overflow-x-clip bg-[#f4f4f4] p-3 sm:p-[23px]">
      <div className="mx-auto max-w-[1440px]">
        <header className="flex min-h-[88px] flex-wrap items-center justify-start gap-3 rounded-[25px] bg-white px-4 py-3 sm:px-5">
          <Link href="/admin" className="flex h-14 w-[177px] shrink-0 items-center gap-2 rounded-full bg-[#f6f6f6] px-3 text-sm font-bold text-[#333]" aria-label="EcoTrade, Dashboard Admin">
            <Asset src="/auth/logo-bsd.svg" width={30} height={30} />
            EcoTrade
          </Link>
          <label className="ml-auto mr-1 flex min-h-11 w-full max-w-[390px] items-center gap-2 rounded-full bg-[#f6f6f6] px-4 text-[#606060] sm:w-[390px]">
            <AdminIcon name="search" size={17} />
            <span className="sr-only">Cari jenis sampah</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari produk" className="w-full bg-transparent text-sm outline-none placeholder:text-[#858585]" />
          </label>
          <div className="flex items-center gap-5 text-sm text-[#353535]">
            <div className="flex items-center gap-2 rounded-full bg-[#f6f6f6] p-1">
              <button type="button" aria-label="Notifikasi" className="grid size-9 place-items-center rounded-full bg-white text-[#333] shadow-[0_1px_4px_rgba(0,0,0,.12)]"><AdminIcon name="bell" size={17} /></button>
              <button type="button" aria-label="Bantuan" className="grid size-9 place-items-center rounded-full bg-white text-[#333]"><AdminIcon name="help" size={17} /></button>
            </div>
            <button type="button" className="flex h-[52px] min-w-[152px] items-center gap-2 rounded-full bg-[#f6f6f6] px-2.5 text-left">
              <Asset src="/auth/logo-bsd.svg" width={30} height={30} />
              <span className="min-w-0"><span className="block max-w-[105px] truncate text-[11px] font-semibold leading-4">Admin BSD</span><span className="block text-[9px] leading-3 text-[#777]">Admin</span></span>
              <AdminIcon name="chevron" size={16} />
            </button>
          </div>
        </header>

        <div className="mt-[15px] grid gap-y-3 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-x-[23px]">
          <aside className="flex flex-col rounded-[25px] bg-white p-4 pt-[26px] sm:px-5 lg:min-h-[calc(100dvh-149px)]">
            <p className="mb-3 text-[13px] text-[#777]">Menu</p>
            <nav aria-label="Menu admin">
              <ul className="space-y-1">
                {navigation.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href} aria-current={item.active ? "page" : undefined} className={`flex min-h-[54px] items-center gap-3 rounded-[12px] px-4 text-[14px] ${item.active ? "bg-[#00e956] font-semibold text-white" : "text-[#3c3c3c] hover:bg-[#f4f8f5]"}`}>
                      <AdminIcon name={item.icon} size={17} />{item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="mt-auto hidden space-y-2 pt-8 lg:block">
              <span className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] text-[#444]"><AdminIcon name="settings" size={17} />Pengaturan</span>
              <Link href="/login" className="flex min-h-10 items-center gap-3 rounded-xl bg-[#f4f4f4] px-3 text-[13px] text-[#d94141]"><AdminIcon name="logout" size={17} />Keluar</Link>
            </div>
          </aside>

          <section className="min-w-0 py-1 sm:py-2">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-[26px] font-bold leading-8 tracking-[-.5px] text-[#222]">Ringkasan Operasional</h1>
                  {simulated ? <span className="rounded-full bg-[#e8f5ed] px-2.5 py-1 text-[10px] font-semibold text-[#16733d]">Data simulasi</span> : null}
                </div>
                <p className="mt-1 text-[13px] text-[#747474]">Pantau setoran, stok sorting hub, dan kinerja pengelola.</p>
              </div>
              <div className="flex min-h-11 items-center gap-2 rounded-full border border-[#e7e7e7] bg-white px-4 text-[12px] text-[#414141]">
                <span aria-hidden="true">▦</span>
                <span>{data ? `${formatDate(data.trends.period.start)} – ${formatDate(data.trends.period.end)}` : "Memuat periode…"}</span>
                <AdminIcon name="chevron" size={15} />
              </div>
            </header>

            {isLoading ? <LoadingState label="Memuat dashboard…" /> : error && !data ? <ErrorState description={error} onRetry={reload} /> : data ? (
              <>
                <section aria-label="Indikator utama" className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
                  <MetricCard label="Setoran selesai" value={completedCount.toLocaleString("id-ID")} hint="Transaksi terverifikasi pada periode" icon="cart" />
                  <MetricCard label="Stok sorting hub" value={formatWeight(Number(data.stock.totalWeight))} hint={`${data.stock.items.length} catatan stok per unit`} icon="box" />
                  <MetricCard label="Pendapatan fee jemput" value={formatRupiah(Number(data.profit.pickupFeeIncome))} hint="Akumulasi sesuai data server" icon="users" />
                  <MetricCard label="Laba-rugi bersih" value={formatRupiah(Number(data.profit.net))} hint="Fee + margin off-taker − promo" icon="money" />
                </section>

                <div className="mt-[26px] grid gap-4 xl:mr-5 xl:grid-cols-[minmax(0,1.46fr)_minmax(300px,1fr)] xl:gap-6">
                  <Card className="rounded-[21px] border-0 bg-white shadow-none">
                    <CardContent className="p-5 sm:p-5">
                      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
                        <div><h2 className="text-[16px] font-bold text-[#252525]">Analisis Setoran</h2><p className="mt-1 text-[11px] text-[#7b7b7b]">Berat terverifikasi per jenis sampah</p></div>
                        <button type="button" className="flex h-9 items-center gap-2 rounded-full border border-[#e8e8e8] px-3 text-[11px] text-[#444]">Periode ini<AdminIcon name="chevron" size={14} /></button>
                      </div>
                      {data.trends.items.length === 0 ? <EmptyState title="Belum ada tren setoran" description="Data akan muncul setelah transaksi selesai." /> : (
                        <div className="relative h-[220px] pl-11 pb-7">
                          <div className="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between" aria-hidden="true">
                            {[100, 75, 50, 25, 0].map((tick) => <div key={tick} className="relative h-px border-t border-dashed border-[#e4e4e4]"><span className="absolute -left-11 -top-[7px] w-9 text-right text-[10px] text-[#777]">{formatWeight(peak * tick / 100).replace(" kg", "")}</span></div>)}
                          </div>
                          <div className="relative flex h-full items-end justify-around gap-3 px-3">
                            {data.trends.items.map((item, index) => {
                              const height = Math.max(20, (Number(item.totalKg) / peak) * 205);
                              return <div key={item.categoryId} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                                <span className={`mb-2 whitespace-nowrap rounded-md px-2 py-1 text-[10px] font-medium ${index === 0 ? "bg-[#00e956] text-white" : "text-[#666]"}`}>{formatWeight(Number(item.totalKg))}</span>
                                <div className={`w-full max-w-[48px] rounded-full ${index === 0 ? "bg-[#00e956]" : "bg-[repeating-linear-gradient(135deg,#00e956_0px,#00e956_3px,#baf3ce_3px,#baf3ce_6px)]"}`} style={{ height }} title={`${item.name}: ${formatWeight(Number(item.totalKg))}`} />
                                <span className="absolute -bottom-6 w-full truncate text-center text-[10px] text-[#686868]">{item.name}</span>
                              </div>;
                            })}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="rounded-[21px] border-0 bg-white shadow-none">
                    <CardContent className="p-5">
                      <div className="mb-4"><h2 className="text-[16px] font-bold text-[#252525]">Total Pemasukan</h2><p className="mt-1 text-[11px] text-[#7b7b7b]">Ringkasan pemasukan dan biaya pengelola</p></div>
                      <div className="mb-3 flex items-center justify-between rounded-xl bg-[#f7f7f7] px-3 py-2 text-[10px] text-[#555]"><span className="font-semibold">Ringkasan komponen</span><span className="flex items-center gap-3"><span className="flex items-center gap-1"><i className="size-2 rounded-sm bg-[#00e956]" />Pemasukan</span><span className="flex items-center gap-1"><i className="size-2 rounded-sm bg-[#202020]" />Biaya</span></span></div>
                      <div className="relative h-[160px] pl-10 pb-7">
                        <div className="absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between" aria-hidden="true">
                          {[100, 66, 33, 0].map((tick) => <div key={tick} className="relative h-px border-t border-dashed border-[#e4e4e4]"><span className="absolute -left-10 -top-[7px] w-8 text-right text-[9px] text-[#777]">{compactRupiah(incomePeak * tick / 100)}</span></div>)}
                        </div>
                        <div className="relative flex h-full items-end justify-around gap-1 px-1">
                          {incomeParts.map((item, index) => <div key={item.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                            <div className={`w-full max-w-9 rounded-t-md ${item.type === "cost" ? "bg-[#242424]" : index % 2 === 0 ? "bg-[repeating-linear-gradient(135deg,#00e956_0px,#00e956_3px,#baf3ce_3px,#baf3ce_6px)]" : "bg-[#00e956]"}`} style={{ height: `${Math.max(5, item.value / incomePeak * 145)}px` }} title={`${item.label}: ${formatRupiah(item.value)}`} />
                            <span className="absolute -bottom-6 w-full truncate text-center text-[9px] text-[#686868]">{item.label}</span>
                          </div>)}
                        </div>
                      </div>
                      <div className="mt-8 rounded-xl bg-[#f7f7f7] px-3 py-2.5">
                        <div className="flex justify-between gap-3 text-[11px]"><span className="text-[#666]">Laba-rugi bersih</span><strong className="font-bold text-[#222]">{formatRupiah(Number(data.profit.net))}</strong></div>
                        <p className="mt-1 text-[9px] text-[#858585]">{data.profit.formula}</p>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card className="mt-[26px] rounded-[21px] border-0 bg-white shadow-none">
                  <CardContent className="p-4 sm:p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div><h2 className="text-[16px] font-bold text-[#252525]">Ringkasan Setoran Terbaru</h2><p className="mt-1 text-[11px] text-[#7b7b7b]">Jumlah transaksi dan berat menurut jenis sampah</p></div>
                      <div className="flex items-center gap-2">
                        <label className="flex h-10 items-center gap-2 rounded-full border border-[#e8e8e8] px-3 text-[#737373]"><AdminIcon name="search" size={15} /><span className="sr-only">Cari jenis sampah</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari" className="w-20 bg-transparent text-[11px] outline-none placeholder:text-[#7b7b7b] sm:w-28" /></label>
                        <label className="flex h-10 items-center gap-2 rounded-full border border-[#e8e8e8] px-3 text-[11px] text-[#4e4e4e]"><AdminIcon name="sort" size={15} /><span className="sr-only">Urutkan ringkasan</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="max-w-[78px] appearance-none bg-transparent outline-none"><option value="weight">Berat</option><option value="count">Jumlah</option><option value="name">Nama</option></select><AdminIcon name="chevron" size={13} /></label>
                      </div>
                    </div>
                    {categories.length === 0 ? <EmptyState title={search ? "Jenis sampah tidak ditemukan" : "Belum ada ringkasan setoran"} description={search ? "Coba kata kunci lain." : "Ringkasan akan muncul ketika ada transaksi selesai."} /> : (
                      <div className="w-full min-w-0">
                        <table className="w-full table-fixed text-left text-[11px]">
                          <thead className="bg-[#f6f6f6] text-[#666]"><tr><th className="rounded-l-lg px-3 py-3 font-medium">Jenis sampah</th><th className="px-3 py-3 font-medium">Periode</th><th className="px-3 py-3 font-medium">Status</th><th className="px-3 py-3 text-right font-medium">Transaksi</th><th className="rounded-r-lg px-3 py-3 text-right font-medium">Berat terkumpul</th></tr></thead>
                          <tbody>{categories.map((item) => <tr key={item.categoryId} className="border-b border-[#ededed] last:border-0"><td className="px-3 py-3.5 font-semibold text-[#343434]">{item.name}</td><td className="px-3 py-3.5 text-[#707070]">{formatDate(data.trends.period.start)} – {formatDate(data.trends.period.end)}</td><td className="px-3 py-3.5"><span className="inline-flex min-w-[74px] justify-center rounded-full bg-[#eaf8e9] px-2 py-1 text-[10px] font-medium text-[#437143]">Selesai</span></td><td className="px-3 py-3.5 text-right text-[#515151]">{item.count.toLocaleString("id-ID")}</td><td className="px-3 py-3.5 text-right font-semibold text-[#343434]">{formatWeight(Number(item.totalKg))}</td></tr>)}</tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {error ? <ErrorState title="Sebagian data gagal dimuat" description={error} onRetry={reload} /> : null}
              </>
            ) : <ErrorState description="Laporan tidak tersedia." onRetry={reload} />}
          </section>
        </div>
      </div>
    </main>
  );
}
