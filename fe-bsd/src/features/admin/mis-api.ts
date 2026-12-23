import { registerMockRoutes, request } from "@/lib/api";
import { isSupabaseEnabled } from "@/lib/supabase/client";
import { sbRpc } from "@/lib/supabase/api";

const useSupabase = isSupabaseEnabled && process.env.NEXT_PUBLIC_AUTH_PROVIDER !== "backend";

export interface MisStockItem {
  unitId: string;
  unitName: string;
  categoryId: string;
  categoryName: string;
  availableWeight: string;
  updatedAt: string;
}

export interface MisStockSummary {
  isSimulated: boolean;
  totalWeight: string;
  items: MisStockItem[];
}

export interface MisTrendItem {
  categoryId: string;
  name: string;
  totalKg: string;
  count: number;
  months: Record<string, string>;
}

export interface MisTrendSummary {
  isSimulated: boolean;
  period: { start: string; end: string };
  items: MisTrendItem[];
}

export interface MisProfitSummary {
  isSimulated: boolean;
  formula: string;
  revenue: string;
  margin: string;
  pickupFeeIncome: string;
  promoCost: string;
  net: string;
}

export const adminMisApi = {
  stock: (signal?: AbortSignal) =>
    useSupabase ? sbRpc<MisStockSummary>("admin_stock_report") : request<MisStockSummary>("/reports/admin/stock", { signal }),
  trends: (signal?: AbortSignal) =>
    useSupabase ? sbRpc<MisTrendSummary>("admin_trends_report", { p_days: 30 }) : request<MisTrendSummary>("/reports/admin/trends", { signal }),
  trendsForDays: (days: number, signal?: AbortSignal) =>
    useSupabase
      ? sbRpc<MisTrendSummary>("admin_trends_report", { p_days: days })
      : request<MisTrendSummary>(`/reports/admin/trends?days=${days}`, { signal }),
  profit: (signal?: AbortSignal) =>
    useSupabase ? sbRpc<MisProfitSummary>("admin_profit_report") : request<MisProfitSummary>("/reports/admin/profit", { signal }),
};

// DATA SIMULASI: dipakai hanya saat NEXT_PUBLIC_API_URL kosong (mode mock FE).
registerMockRoutes({
  "GET /reports/admin/stock": async () => ({
    isSimulated: true,
    totalWeight: "1820.500",
    items: [
      {
        unitId: "cikutra",
        unitName: "Bank Sampah Cikutra",
        categoryId: "kertas",
        categoryName: "Kertas",
        availableWeight: "620.000",
        updatedAt: "2026-11-29T07:00:00.000Z",
      },
      {
        unitId: "widyatama",
        unitName: "Bank Sampah Widyatama",
        categoryId: "plastik",
        categoryName: "Plastik",
        availableWeight: "480.500",
        updatedAt: "2026-11-29T07:00:00.000Z",
      },
      {
        unitId: "cikutra",
        unitName: "Bank Sampah Cikutra",
        categoryId: "logam",
        categoryName: "Logam",
        availableWeight: "720.000",
        updatedAt: "2026-11-29T07:00:00.000Z",
      },
    ],
  }),
  "GET /reports/admin/trends": async () => ({
    isSimulated: true,
    period: { start: "2026-10-30", end: "2026-11-29" },
    items: [
      {
        categoryId: "plastik",
        name: "Plastik",
        totalKg: "412.500",
        count: 86,
        months: { "2026-11": "412.500" },
      },
      {
        categoryId: "kertas",
        name: "Kertas",
        totalKg: "288.000",
        count: 54,
        months: { "2026-11": "288.000" },
      },
      {
        categoryId: "logam",
        name: "Logam",
        totalKg: "96.750",
        count: 21,
        months: { "2026-11": "96.750" },
      },
    ],
  }),
  "GET /reports/admin/profit": async () => ({
    isSimulated: true,
    formula: "pickup fee + margin off-taker - promo",
    revenue: "12000000.00",
    margin: "3200000.00",
    pickupFeeIncome: "870000.00",
    promoCost: "300000.00",
    net: "3770000.00",
  }),
});
