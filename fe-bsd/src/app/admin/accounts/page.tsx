"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Card, CardContent, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { AdminShell } from "@/app/admin/admin-shell";
import { adminAccountsApi, type AdminAccount } from "@/features/admin/accounts-api";
import { masterDataApi, type MasterUnit } from "@/features/admin/master-data-api";
import { userMessage } from "@/lib/api";

type RoleFilter = "semua" | AdminAccount["role"];
type StatusFilter = "semua" | AdminAccount["status"];

const tabs: { value: RoleFilter; label: string }[] = [
  { value: "semua", label: "Semua" },
  { value: "nasabah", label: "Nasabah" },
  { value: "petugas", label: "Petugas" },
  { value: "admin", label: "Admin" },
];

const inputClass = "mt-1 min-h-11 w-full rounded-xl border border-[#dfe5e1] bg-white px-3 text-sm text-[#28332c] outline-none focus:border-[#00b94b] focus:ring-2 focus:ring-[#00b94b]/15";
const labelClass = "block text-xs font-semibold text-[#49544d]";
const buttonClass = "inline-flex min-h-10 items-center justify-center rounded-xl bg-[#00d951] px-4 text-sm font-semibold text-[#073b1e] hover:bg-[#00c84b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#07873b] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass = "inline-flex min-h-9 items-center justify-center rounded-lg border border-[#dce3de] bg-white px-3 text-xs font-semibold text-[#465149] hover:bg-[#f7faf8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#07873b] disabled:opacity-50";

function roleName(role: AdminAccount["role"]) {
  if (role === "admin") return "Admin";
  if (role === "petugas") return "Petugas";
  return "Nasabah";
}

function RolePill({ role }: { role: AdminAccount["role"] }) {
  const tones = {
    admin: "bg-[#eaf0ff] text-[#34529a]",
    petugas: "bg-[#e8f5ed] text-[#16733d]",
    nasabah: "bg-[#f2f3f2] text-[#5e6861]",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${tones[role]}`}>{roleName(role)}</span>;
}

export default function AdminAccountsPage() {
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [units, setUnits] = useState<MasterUnit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("semua");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("semua");
  const [showCreate, setShowCreate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", role: "petugas" as "petugas" | "admin", unitId: "" });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    Promise.all([adminAccountsApi.list(controller.signal), masterDataApi.units(controller.signal)])
      .then(([nextAccounts, nextUnits]) => {
        if (!active) return;
        setAccounts(nextAccounts);
        setUnits(nextUnits);
        setForm((current) => ({ ...current, unitId: current.unitId || nextUnits[0]?.id || "" }));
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
  }, [reloadKey]);

  const reload = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  }, []);
  const unitName = useMemo(() => new Map(units.map((unit) => [unit.id, unit.name])), [units]);
  const query = search.trim().toLowerCase();
  const visibleAccounts = accounts.filter((account) => {
    const matchesRole = roleFilter === "semua" || account.role === roleFilter;
    const matchesStatus = statusFilter === "semua" || account.status === statusFilter;
    const name = `${account.name} ${account.email} ${account.phone ?? ""}`.toLowerCase();
    return matchesRole && matchesStatus && name.includes(query);
  });
  const activeCount = accounts.filter((account) => account.status === "active").length;
  const staffCount = accounts.filter((account) => account.role === "petugas").length;

  function closeCreate() {
    setShowCreate(false);
    setActionError(null);
    setForm((current) => ({ ...current, name: "", email: "", phone: "", password: "", role: "petugas" }));
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    setSuccess(null);
    setIsSaving(true);
    try {
      await adminAccountsApi.create({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        role: form.role,
        ...(form.role === "petugas" ? { unitId: form.unitId } : {}),
      });
      setSuccess(`Akun ${form.role === "petugas" ? "petugas" : "admin"} berhasil dibuat dan aktif.`);
      closeCreate();
      reload();
    } catch (cause) {
      setActionError(cause instanceof Error && cause.message ? cause.message : userMessage(cause));
    } finally {
      setIsSaving(false);
    }
  }

  async function changeStatus(account: AdminAccount) {
    setActionError(null);
    setSuccess(null);
    try {
      const status = account.status === "active" ? "inactive" : "active";
      await adminAccountsApi.setStatus(account.id, status);
      setSuccess(`Akun ${account.name} berhasil ${status === "active" ? "diaktifkan" : "dinonaktifkan"}.`);
      reload();
    } catch (cause) {
      setActionError(userMessage(cause));
    }
  }

  return (
<AdminShell active="accounts" search={search} onSearchChange={setSearch} searchPlaceholder="Cari akun">
      <div className="min-w-0 space-y-4">
            <header className="flex flex-wrap items-end justify-between gap-3 px-1">
              <div><h1 className="text-[26px] font-bold leading-8 tracking-[-.5px] text-[#222824]">Pengelolaan Akun</h1><p className="mt-1 text-sm text-[#737b76]">Kelola akses nasabah, petugas, dan admin.</p></div>
              <button type="button" onClick={() => { setActionError(null); setSuccess(null); setShowCreate(true); }} className={buttonClass}>＋ Buat akun</button>
            </header>

            <section aria-label="Ringkasan akun" className="grid gap-3 sm:grid-cols-3">
              <Card className="rounded-2xl border-0 bg-white shadow-none"><CardContent className="p-4"><p className="text-xs text-[#747d77]">Total akun</p><p className="mt-1 text-2xl font-bold text-[#242b26]">{accounts.length}</p></CardContent></Card>
              <Card className="rounded-2xl border-0 bg-white shadow-none"><CardContent className="p-4"><p className="text-xs text-[#747d77]">Akun aktif</p><p className="mt-1 text-2xl font-bold text-[#242b26]">{activeCount}</p></CardContent></Card>
              <Card className="rounded-2xl border-0 bg-white shadow-none"><CardContent className="p-4"><p className="text-xs text-[#747d77]">Akun petugas</p><p className="mt-1 text-2xl font-bold text-[#242b26]">{staffCount}</p></CardContent></Card>
            </section>

            <Card className="rounded-[20px] border-0 bg-white shadow-none"><CardContent className="p-4 sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter peran akun">{tabs.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={roleFilter === tab.value} onClick={() => setRoleFilter(tab.value)} className={`min-h-10 rounded-full px-4 text-xs font-semibold ${roleFilter === tab.value ? "bg-[#00d951] text-[#073b1e]" : "bg-[#f2f5f3] text-[#5c665f]"}`}>{tab.label}</button>)}</div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="account-status">Filter status akun</label><select id="account-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)} className="min-h-10 rounded-xl border border-[#e0e5e1] bg-white px-3 text-xs"><option value="semua">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option></select>
                </div>
              </div>

              {success ? <p role="status" className="mb-4 rounded-xl bg-[#eaf8ef] px-4 py-3 text-sm text-[#176b39]">{success}</p> : null}
              {actionError ? <p role="alert" className="mb-4 rounded-xl bg-[#fff0ef] px-4 py-3 text-sm text-[#a33b35]">{actionError}</p> : null}
              {showCreate ? <section className="mb-5 rounded-2xl border border-[#dcefe2] bg-[#f6fcf8] p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-semibold text-[#28332c]">Buat akun staf</h2><p className="mt-1 text-xs text-[#6e7972]">Akun staf dibuat oleh admin dan langsung aktif.</p></div><button type="button" onClick={closeCreate} className={secondaryButtonClass}>Tutup</button></div>
                <form onSubmit={createAccount} className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClass}>Nama lengkap<input required maxLength={120} pattern="[a-zA-Z0-9\s\-'_]+" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputClass} /></label>
                  <label className={labelClass}>Peran<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as "petugas" | "admin" })} className={inputClass}><option value="petugas">Petugas</option><option value="admin">Admin</option></select></label>
                  <label className={labelClass}>Email<input required type="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={inputClass} /></label>
                  <label className={labelClass}>Nomor telepon<input required type="tel" pattern="[0-9+\-\s]{7,20}" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className={inputClass} placeholder="08xxxxxxxxxx" /></label>
                  <label className={labelClass}>Kata sandi awal<input required type="password" minLength={8} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,}" title="Min. 8 karakter, huruf besar/kecil, angka, dan simbol (termasuk underscore)" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className={inputClass} autoComplete="new-password" /><span className="mt-1 block font-normal text-[#7a827d]">Min. 8 karakter, huruf besar/kecil, angka, dan simbol.</span></label>
                  {form.role === "petugas" ? <label className={labelClass}>Unit tugas<select required value={form.unitId} onChange={(event) => setForm({ ...form, unitId: event.target.value })} className={inputClass}><option value="">Pilih unit</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label> : <p className="self-center text-xs text-[#6e7972]">Admin memiliki akses lintas unit.</p>}
                  <div className="flex gap-2 sm:col-span-2"><button disabled={isSaving || (form.role === "petugas" && units.length === 0)} className={buttonClass}>{isSaving ? "Membuat akun…" : "Buat akun"}</button><button type="button" onClick={closeCreate} className={secondaryButtonClass}>Batal</button></div>
                </form>
              </section> : null}

              {error ? <ErrorState title="Daftar akun gagal dimuat" description={error} onRetry={reload} /> : isLoading ? <LoadingState label="Memuat daftar akun…" /> : visibleAccounts.length === 0 ? <EmptyState title={query || roleFilter !== "semua" || statusFilter !== "semua" ? "Akun tidak ditemukan" : "Belum ada akun"} description={query || roleFilter !== "semua" || statusFilter !== "semua" ? "Ubah pencarian atau filter untuk melihat akun lainnya." : "Akun akan muncul setelah dibuat atau mendaftar."} /> : <div className="w-full min-w-0"><table className="w-full table-fixed text-left text-sm"><thead className="bg-[#f7f8f7] text-xs text-[#727a75]"><tr><th className="rounded-l-lg px-3 py-3">Nama akun</th><th className="px-3 py-3">Kontak</th><th className="px-3 py-3">Peran</th><th className="px-3 py-3">Unit tugas</th><th className="px-3 py-3">Status</th><th className="rounded-r-lg px-3 py-3 text-right">Aksi</th></tr></thead><tbody>{visibleAccounts.map((account) => {
                const accountUnits = account.unitStaffs.map((assignment) => unitName.get(assignment.unitId)).filter(Boolean).join(", ");
                return <tr key={account.id} className="border-b border-[#eef0ee] last:border-0"><td className="px-3 py-4"><p className="font-semibold text-[#343b36]">{account.name}</p><p className="mt-1 text-[11px] text-[#7b837e]">Terdaftar {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(account.createdAt))}</p></td><td className="px-3 py-4 text-xs text-[#606a63]"><span className="block">{account.email}</span><span className="mt-1 block">{account.phone || "Telepon belum diisi"}</span></td><td className="px-3 py-4"><RolePill role={account.role} /></td><td className="px-3 py-4 text-xs text-[#606a63]">{accountUnits || (account.role === "admin" ? "Semua unit" : "—")}</td><td className="px-3 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${account.status === "active" ? "bg-[#e7f7ed] text-[#13753c]" : "bg-[#fff0ef] text-[#a33b35]"}`}>{account.status === "active" ? "Aktif" : "Nonaktif"}</span></td><td className="px-3 py-4 text-right"><button type="button" onClick={() => void changeStatus(account)} className={secondaryButtonClass}>{account.status === "active" ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>;
              })}</tbody></table></div>}
            </CardContent></Card>
            <p className="px-1 text-[11px] text-[#737b76]">Untuk keamanan, akun admin yang sedang digunakan tidak dapat dinonaktifkan. Perubahan role dan status divalidasi oleh server.</p>
          </div>
    </AdminShell>
  );
}
