import Link from "next/link";
import type { ReactNode } from "react";
import { Asset } from "@/components/ui/asset";

type AdminPage = "dashboard" | "data-master" | "reports" | "accounts" | "offtaker";

const navigation: { label: string; href: string; id: AdminPage }[] = [
  { label: "Dashboard", href: "/admin", id: "dashboard" },
  { label: "Data Master", href: "/admin/data-master", id: "data-master" },
  { label: "Laporan", href: "/admin/reports", id: "reports" },
  { label: "Pengelolaan Akun", href: "/admin/accounts", id: "accounts" },
];

function Icon({ name, size = 18 }: { name: "dashboard" | "master" | "reports" | "accounts" | "offtaker" | "search" | "bell" | "help" | "chevron" | "settings" | "logout"; size?: number }) {
  const paths = {
    dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.2" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.2" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.2" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.2" /></>,
    master: <><ellipse cx="12" cy="5" rx="7.5" ry="3" /><path d="M4.5 5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V5M4.5 11v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6" /></>,
    reports: <><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M7.5 16v-4m4 4V8m4 8v-6" /></>,
    accounts: <><path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20" /><circle cx="9.5" cy="7" r="3.5" /><path d="M17 11a3.5 3.5 0 0 0 0-7m4 16v-1.5a4 4 0 0 0-3-3.87" /></>,
    offtaker: <><path d="M3.5 9.5 12 4l8.5 5.5V20h-17V9.5Z" /><path d="M9 20v-6h6v6M7.5 11h.01M16.5 11h.01" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4.2 4.2" /></>,
    bell: <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4" />,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.7 9a2.4 2.4 0 1 1 4.3 1.5c-1.2 1.2-2 1.4-2 3m0 3h.01" /></>,
    chevron: <path d="m7 10 5 5 5-5" />,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.2 1-.9 1.6-1.5-.5a7.8 7.8 0 0 1-1.6.9l-.3 1.6h-1.9l-.3-1.6a7.8 7.8 0 0 1-1.7-.9l-1.5.5-.9-1.6 1.2-1a7.1 7.1 0 0 1 0-1.9l-1.2-1 .9-1.6 1.5.5a7.8 7.8 0 0 1 1.7-.9l.3-1.6h1.9l.3 1.6a7.8 7.8 0 0 1 1.6.9l1.5-.5.9 1.6-1.2 1a7.1 7.1 0 0 1 0 1.8Z" /></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  };

  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function AdminShell({
  active,
  search,
  onSearchChange,
  searchPlaceholder,
  children,
}: {
  active: AdminPage;
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-dvh overflow-x-clip bg-[#f4f4f4] p-3 sm:p-[23px]">
      <div className="mx-auto max-w-[1440px]">
        <header className="flex min-h-[88px] flex-wrap items-center justify-start gap-3 rounded-[25px] bg-white px-4 py-3 sm:px-5">
          <Link href="/admin" className="flex h-14 w-[177px] shrink-0 items-center gap-2 rounded-full bg-[#f6f6f6] px-3 text-sm font-bold text-[#333]" aria-label="EcoTrade, Dashboard Admin">
            <Asset src="/auth/logo-bsd.svg" width={30} height={30} />EcoTrade
          </Link>
          <label className="ml-auto mr-1 flex min-h-11 w-full max-w-[390px] items-center gap-2 rounded-full bg-[#f6f6f6] px-4 text-[#606060] sm:w-[390px]">
            <Icon name="search" size={17} />
            <span className="sr-only">{searchPlaceholder}</span>
            <input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder={searchPlaceholder} className="w-full bg-transparent text-sm outline-none placeholder:text-[#858585]" />
          </label>
          <div className="flex items-center gap-5 text-sm text-[#353535]">
            <div className="flex items-center gap-2 rounded-full bg-[#f6f6f6] p-1">
              <button type="button" aria-label="Notifikasi" className="grid size-9 place-items-center rounded-full bg-white text-[#333] shadow-[0_1px_4px_rgba(0,0,0,.12)]"><Icon name="bell" size={17} /></button>
              <button type="button" aria-label="Bantuan" className="grid size-9 place-items-center rounded-full bg-white text-[#333]"><Icon name="help" size={17} /></button>
            </div>
            <button type="button" className="flex h-[52px] min-w-[152px] items-center gap-2 rounded-full bg-[#f6f6f6] px-2.5 text-left">
              <Asset src="/auth/logo-bsd.svg" width={30} height={30} />
              <span className="min-w-0"><span className="block max-w-[105px] truncate text-[11px] font-semibold leading-4">Admin BSD</span><span className="block text-[9px] leading-3 text-[#777]">Admin</span></span>
              <Icon name="chevron" size={16} />
            </button>
          </div>
        </header>

        <div className="mt-[15px] grid gap-y-3 lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-x-[23px]">
          <aside className="flex flex-col rounded-[25px] bg-white p-4 pt-[26px] sm:px-5 lg:min-h-[calc(100dvh-149px)]">
            <p className="mb-3 text-[13px] text-[#777]">Menu</p>
            <nav aria-label="Menu admin">
              <ul className="space-y-1">
                {navigation.map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} aria-current={item.id === active ? "page" : undefined} className={`flex min-h-[54px] items-center gap-3 rounded-[12px] px-4 text-[14px] ${item.id === active ? "bg-[#00e956] font-semibold text-white" : "text-[#3c3c3c] hover:bg-[#f4f8f5]"}`}>
                      <Icon name={item.id === "data-master" ? "master" : item.id} size={17} />{item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="mt-auto hidden space-y-2 pt-8 lg:block">
              <span className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] text-[#444]"><Icon name="settings" size={17} />Pengaturan</span>
              <Link href="/login" className="flex min-h-10 items-center gap-3 rounded-xl bg-[#f4f4f4] px-3 text-[13px] text-[#d94141]"><Icon name="logout" size={17} />Keluar</Link>
            </div>
          </aside>
          <section className="min-w-0 py-1 sm:py-2">{children}</section>
        </div>
      </div>
    </main>
  );
}
