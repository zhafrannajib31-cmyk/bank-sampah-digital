"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, EmptyState, ErrorState, LoadingState } from "@/components/ui";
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

export default function AdminHomePage() {
  const [data, setData] = useState<MisData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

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
        if (!active) return;
        setData({ stock, trends, profit });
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

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  return (
    <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col gap-4 px-5 py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-heading">Dashboard Admin</h1>
          <p className="text-body-sm text-subtle">
            Stok sorting hub, tren sampah, dan laba-rugi pengelola
          </p>
        </div>
        <span className="rounded-full bg-blue-light px-3 py-1 text-[12px] font-semibold text-blue-dark">
          Data simulasi
        </span>
      </header>

      {isLoading ? (
        <LoadingState label="Memuat laporan…" />
      ) : error && !data ? (
        <ErrorState description={error} onRetry={reload} />
      ) : data ? (
        <>
          <section aria-label="Ringkasan laba-rugi" className="flex flex-col gap-3">
            <h2 className="text-h4 text-heading">Laba-Rugi Pengelola</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="text-body-sm text-subtle">
                    Pendapatan penjualan
                  </CardTitle>
                  <p className="text-h4 text-heading">
                    {formatRupiah(Number(data.profit.revenue))}
                  </p>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="text-body-sm text-subtle">
                    Margin off-taker
                  </CardTitle>
                  <p className="text-h4 text-heading">{formatRupiah(Number(data.profit.margin))}</p>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="text-body-sm text-subtle">
                    Pendapatan fee jemput
                  </CardTitle>
                  <p className="text-h4 text-heading">
                    {formatRupiah(Number(data.profit.pickupFeeIncome))}
                  </p>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="text-body-sm text-subtle">
                    Biaya promo
                  </CardTitle>
                  <p className="text-h4 text-heading">{formatRupiah(Number(data.profit.promoCost))}</p>
                </CardHeader>
              </Card>
              <Card className="border-green-dark bg-green-light sm:col-span-2 lg:col-span-3">
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="text-body-sm text-green-dark-active">
                    Laba-rugi bersih
                  </CardTitle>
                  <p className="text-h3 font-bold text-green-dark-active">
                    {formatRupiah(Number(data.profit.net))}
                  </p>
                  <p className="text-[12px] text-green-dark-active/80">
                    Rumus: {data.profit.formula}
                  </p>
                </CardHeader>
              </Card>
            </div>
          </section>

          <section aria-label="Stok sorting hub" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-h4 text-heading">Stok Sorting Hub</h2>
              <p className="text-body-sm text-subtle">
                Total {formatWeight(Number(data.stock.totalWeight))}
              </p>
            </div>
            {data.stock.items.length === 0 ? (
              <EmptyState title="Belum ada stok" description="Stok akan muncul setelah setoran diverifikasi." />
            ) : (
              <Card>
                <CardContent className="overflow-x-auto p-0">
                  <table className="w-full text-left text-body-sm">
                    <thead className="bg-mist text-subtle">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-semibold">Unit</th>
                        <th scope="col" className="px-4 py-3 font-semibold">Jenis</th>
                        <th scope="col" className="px-4 py-3 text-right font-semibold">Berat tersedia</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.stock.items.map((item) => (
                        <tr key={`${item.unitId}-${item.categoryId}`} className="border-t border-line">
                          <td className="px-4 py-3 text-foreground">{item.unitName}</td>
                          <td className="px-4 py-3 text-foreground">{item.categoryName}</td>
                          <td className="px-4 py-3 text-right font-semibold text-foreground">
                            {formatWeight(Number(item.availableWeight))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            )}
          </section>

          <section aria-label="Tren jenis sampah" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-h4 text-heading">Tren Jenis Sampah</h2>
              <p className="text-body-sm text-subtle">
                {data.trends.period.start} s.d. {data.trends.period.end}
              </p>
            </div>
            {data.trends.items.length === 0 ? (
              <EmptyState title="Belum ada tren" description="Tren muncul dari transaksi yang sudah selesai." />
            ) : (
              <Card>
                <CardContent className="flex flex-col gap-3">
                  {data.trends.items.map((item) => (
                    <div key={item.categoryId} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{item.name}</span>
                      <span className="text-body-sm text-subtle">
                        {formatWeight(Number(item.totalKg))} · {item.count} transaksi ·{" "}
                        {Object.entries(item.months)
                          .map(([month, weight]) => `${month}: ${formatWeight(Number(weight))}`)
                          .join(", ")}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </section>

          {error ? (
            <ErrorState
              title="Sebagian data gagal dimuat"
              description={error}
              onRetry={reload}
            />
          ) : null}

          <p className="pb-4 text-center text-[12px] text-subtle">
            Angka di atas adalah data simulasi; angka produksi berasal dari laporan server.
          </p>
        </>
      ) : (
        <ErrorState description="Laporan tidak tersedia." onRetry={reload} />
      )}
    </main>
  );
}
