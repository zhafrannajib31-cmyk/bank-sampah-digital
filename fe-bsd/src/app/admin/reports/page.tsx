"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { AdminShell } from "@/app/admin/admin-shell";
import {
  adminMisApi,
  type MisProfitSummary,
  type MisStockSummary,
  type MisTrendSummary,
} from "@/features/admin/mis-api";
import { formatRupiah, formatWeight } from "@/features/nasabah/format";
import { userMessage } from "@/lib/api";

interface ReportData {
  stock: MisStockSummary;
  trends: MisTrendSummary;
  profit: MisProfitSummary;
}

const periods = [
  { days: 7, label: "7 hari" },
  { days: 30, label: "30 hari" },
  { days: 90, label: "90 hari" },
  { days: 365, label: "1 tahun" },
];

function ReportStat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card className="rounded-2xl border-0 bg-white shadow-none">
      <CardContent className="p-4">
        <p className="text-xs text-[#737b76]">{label}</p>
        <p className="mt-2 text-2xl font-bold tracking-tight text-[#242b26]">{value}</p>
        <p className="mt-1 text-[11px] text-[#818983]">{note}</p>
      </CardContent>
    </Card>
  );
}

export default function AdminReportsPage() {
  const [days, setDays] = useState(30);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    Promise.all([
      adminMisApi.stock(controller.signal),
      adminMisApi.trendsForDays(days, controller.signal),
      adminMisApi.profit(controller.signal),
    ])
      .then(([stock, trends, profit]) => {
        if (active) setData({ stock, trends, profit });
      })
      .catch((cause: unknown) => {
        if (active) setError(userMessage(cause));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [days, reloadKey]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  }, []);
  const query = search.trim().toLowerCase();
  const visibleTrends = data?.trends.items.filter((item) => item.name.toLowerCase().includes(query)) ?? [];
  const visibleStock = data?.stock.items.filter((item) => `${item.unitName} ${item.categoryName}`.toLowerCase().includes(query)) ?? [];
  const totalTransactions = visibleTrends.reduce((total, item) => total + item.count, 0);
  const peakWeight = Math.max(...(data?.trends.items.map((item) => Number(item.totalKg)) ?? [0]), 1);
  const simulated = Boolean(data && (data.stock.isSimulated || data.trends.isSimulated || data.profit.isSimulated));

  return (
<AdminShell active="reports" search={search} onSearchChange={setSearch} searchPlaceholder="Cari laporan">
      <div className="min-w-0 space-y-4">
            <header className="flex flex-wrap items-end justify-between gap-3 px-1">
              <div><h1 className="text-[26px] font-bold leading-8 tracking-[-.5px] text-[#222824]">Laporan</h1><p className="mt-1 text-sm text-[#737b76]">Pantau stok, tren setoran, dan ringkasan keuangan.</p></div>
              <label className="text-xs font-semibold text-[#626b65]">Periode tren
                <select aria-label="Periode tren laporan" value={days} onChange={(event) => { setIsLoading(true); setError(null); setDays(Number(event.target.value)); }} className="ml-2 min-h-10 rounded-xl border border-[#e0e5e1] bg-white px-3 text-sm font-medium text-[#303832]">
                  {periods.map((period) => <option key={period.days} value={period.days}>{period.label}</option>)}
                </select>
              </label>
            </header>

            {simulated ? <p className="w-fit rounded-full bg-[#e8f5ed] px-3 py-1 text-[11px] font-semibold text-[#16733d]">Data simulasi</p> : null}
            {isLoading ? <LoadingState label="Memuat laporan…" /> : error && !data ? <ErrorState description={error} onRetry={reload} /> : data ? <>
              <section aria-label="Ringkasan laporan" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <ReportStat label="Stok tersedia" value={formatWeight(Number(data.stock.totalWeight))} note="Stok sorting hub saat ini" />
                <ReportStat label="Setoran selesai" value={totalTransactions.toLocaleString("id-ID")} note={`Dalam ${periods.find((period) => period.days === days)?.label}`} />
                <ReportStat label="Pendapatan fee jemput" value={formatRupiah(Number(data.profit.pickupFeeIncome))} note="Akumulasi sesuai data API" />
                <ReportStat label="Laba-rugi bersih" value={formatRupiah(Number(data.profit.net))} note="Fee + margin − promo" />
              </section>

              <div className="grid gap-4 xl:grid-cols-2">
                <Card className="rounded-[20px] border-0 bg-white shadow-none"><CardContent className="p-5 sm:p-6">
                  <div className="mb-5"><h2 className="font-bold text-[#28312b]">Tren Setoran per Jenis</h2><p className="mt-1 text-xs text-[#7a827d]">Periode {data.trends.period.start} – {data.trends.period.end}</p></div>
                  {visibleTrends.length === 0 ? <EmptyState title={query ? "Jenis sampah tidak ditemukan" : "Belum ada data tren"} description={query ? "Coba kata kunci lain." : "Transaksi selesai akan muncul pada laporan tren."} /> : <div className="space-y-4">{visibleTrends.map((item) => {
                    const percent = Math.max(4, (Number(item.totalKg) / peakWeight) * 100);
                    return <div key={item.categoryId}><div className="mb-1 flex justify-between gap-3 text-xs"><span className="font-semibold text-[#364039]">{item.name}</span><span className="text-[#737b76]">{formatWeight(Number(item.totalKg))} · {item.count} transaksi</span></div><div className="h-3 overflow-hidden rounded-full bg-[#eef3ef]"><div className="h-full rounded-full bg-[#00d951]" style={{ width: `${percent}%` }} /></div></div>;
                  })}</div>}
                </CardContent></Card>

                <Card className="rounded-[20px] border-0 bg-white shadow-none"><CardContent className="p-5 sm:p-6">
                  <div className="mb-5"><h2 className="font-bold text-[#28312b]">Rincian Keuangan</h2><p className="mt-1 text-xs text-[#7a827d]">Nilai sesuai ringkasan dari server</p></div>
                  <dl className="divide-y divide-[#edf0ed]">
                    <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-[#69716d]">Pendapatan penjualan</dt><dd className="font-semibold text-[#343b36]">{formatRupiah(Number(data.profit.revenue))}</dd></div>
                    <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-[#69716d]">Margin off-taker</dt><dd className="font-semibold text-[#343b36]">{formatRupiah(Number(data.profit.margin))}</dd></div>
                    <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-[#69716d]">Pendapatan fee jemput</dt><dd className="font-semibold text-[#343b36]">{formatRupiah(Number(data.profit.pickupFeeIncome))}</dd></div>
                    <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-[#69716d]">Biaya promo</dt><dd className="font-semibold text-[#343b36]">{formatRupiah(Number(data.profit.promoCost))}</dd></div>
                    <div className="mt-3 flex justify-between gap-4 rounded-xl bg-[#effbf3] px-4 py-3 text-sm"><dt className="font-semibold text-[#287044]">Laba-rugi bersih</dt><dd className="font-bold text-[#148443]">{formatRupiah(Number(data.profit.net))}</dd></div>
                  </dl>
                  <p className="mt-3 text-[11px] text-[#7a827d]">Rumus: {data.profit.formula}</p>
                  <p className="mt-1 text-[11px] text-[#7a827d]">Catatan: API laba-rugi saat ini belum menyediakan filter periode.</p>
                </CardContent></Card>
              </div>

              <Card className="rounded-[20px] border-0 bg-white shadow-none"><CardContent className="p-5 sm:p-6">
                <div className="mb-4"><h2 className="font-bold text-[#28312b]">Stok Sorting Hub</h2><p className="mt-1 text-xs text-[#7a827d]">Ringkasan stok terkini berdasarkan unit dan jenis sampah</p></div>
                {visibleStock.length === 0 ? <EmptyState title={query ? "Stok tidak ditemukan" : "Belum ada stok"} description={query ? "Coba kata kunci lain." : "Stok akan dicatat setelah setoran diproses."} /> : <div className="w-full min-w-0"><table className="w-full table-fixed text-left text-sm"><thead className="bg-[#f7f8f7] text-xs text-[#727a75]"><tr><th className="rounded-l-lg px-3 py-3">Unit</th><th className="px-3 py-3">Jenis sampah</th><th className="px-3 py-3 text-right">Berat tersedia</th><th className="rounded-r-lg px-3 py-3 text-right">Diperbarui</th></tr></thead><tbody>{visibleStock.map((item) => <tr key={`${item.unitId}-${item.categoryId}`} className="border-b border-[#eef0ee] last:border-0"><td className="px-3 py-3 text-[#414a44]">{item.unitName}</td><td className="px-3 py-3 font-medium text-[#343b36]">{item.categoryName}</td><td className="px-3 py-3 text-right font-semibold text-[#343b36]">{formatWeight(Number(item.availableWeight))}</td><td className="px-3 py-3 text-right text-xs text-[#737b76]">{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(item.updatedAt))}</td></tr>)}</tbody></table></div>}
              </CardContent></Card>
              {error ? <ErrorState title="Sebagian laporan gagal dimuat" description={error} onRetry={reload} /> : null}
              {simulated ? <p className="pb-2 text-center text-[11px] text-[#737b76]">Data laporan ditandai simulasi sesuai respons server.</p> : null}
            </> : <ErrorState description="Laporan tidak tersedia." onRetry={reload} />}
          </div>
    </AdminShell>
  );
}
