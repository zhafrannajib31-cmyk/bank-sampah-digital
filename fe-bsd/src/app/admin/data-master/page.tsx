"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Card, CardContent, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { AdminShell } from "@/app/admin/admin-shell";
import {
  masterDataApi,
  type MasterCategory,
  type MasterPrice,
  type MasterUnit,
} from "@/features/admin/master-data-api";
import { formatRupiah } from "@/features/nasabah/format";
import { userMessage } from "@/lib/api";

type Tab = "categories" | "prices" | "units";

const tabs: { id: Tab; label: string }[] = [
  { id: "categories", label: "Jenis sampah" },
  { id: "prices", label: "Harga" },
  { id: "units", label: "Unit bank sampah" },
];

const inputClass =
  "mt-1 min-h-11 w-full rounded-xl border border-[#dfe5e1] bg-white px-3 text-sm text-[#28332c] outline-none transition focus:border-[#00b94b] focus:ring-2 focus:ring-[#00b94b]/15";
const labelClass = "block text-xs font-semibold text-[#49544d]";
const buttonClass =
  "inline-flex min-h-10 items-center justify-center rounded-xl bg-[#00d951] px-4 text-sm font-semibold text-[#073b1e] transition hover:bg-[#00c84b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#07873b] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass =
  "inline-flex min-h-9 items-center justify-center rounded-lg border border-[#dce3de] bg-white px-3 text-xs font-semibold text-[#465149] hover:bg-[#f7faf8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#07873b] disabled:opacity-50";
const operatingDays = [
  ["mon", "Senin"],
  ["tue", "Selasa"],
  ["wed", "Rabu"],
  ["thu", "Kamis"],
  ["fri", "Jumat"],
  ["sat", "Sabtu"],
  ["sun", "Minggu"],
] as const;

function emptyOperatingHours() {
  return Object.fromEntries(operatingDays.map(([key]) => [key, ""])) as Record<string, string>;
}

function tomorrowDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string | null) {
  if (!value) return "Tanpa tanggal akhir";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(value));
}

function formatOperatingHours(value: unknown) {
  if (typeof value === "string") return value || "Jam operasional belum diatur";
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length ? entries.map(([day, hours]) => `${day}: ${String(hours)}`).join(" · ") : "Jam operasional belum diatur";
  }
  return "Jam operasional belum diatur";
}

function readOperatingHours(value: unknown): Record<string, string> {
  let candidate = value;
  if (typeof value === "string") {
    try {
      candidate = JSON.parse(value) as unknown;
    } catch {
      return { mon: value };
    }
  }
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return emptyOperatingHours();
  return Object.fromEntries(
    Object.entries(candidate).filter(([, hours]) => typeof hours === "string"),
  ) as Record<string, string>;
}

function StatusPill({ active, children }: { active: boolean; children: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${active ? "bg-[#e7f7ed] text-[#13753c]" : "bg-[#f0f1f0] text-[#68716b]"}`}>
      {children}
    </span>
  );
}

function FormPanel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-4 rounded-2xl border border-[#dcefe2] bg-[#f6fcf8] p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-semibold text-[#28332c]">{title}</h3>
        <button type="button" onClick={onClose} className={secondaryButtonClass}>Tutup</button>
      </div>
      {children}
    </section>
  );
}

export default function AdminDataMasterPage() {
  const [tab, setTab] = useState<Tab>("categories");
  const [categories, setCategories] = useState<MasterCategory[]>([]);
  const [prices, setPrices] = useState<MasterPrice[]>([]);
  const [units, setUnits] = useState<MasterUnit[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<MasterCategory | null>(null);
  const [editingUnit, setEditingUnit] = useState<MasterUnit | null>(null);
  const [categoryForm, setCategoryForm] = useState({ name: "", description: "" });
  const [priceForm, setPriceForm] = useState({ categoryId: "", unitId: "", pricePerKg: "", effectiveFrom: "" });
  const [minEffectiveFrom, setMinEffectiveFrom] = useState("");

  const [unitForm, setUnitForm] = useState({ name: "", address: "", contactPhone: "", operatingHours: emptyOperatingHours(), serviceStatus: "open" as MasterUnit["serviceStatus"], publicationStatus: "draft" as MasterUnit["publicationStatus"] });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    Promise.all([
      masterDataApi.categories(controller.signal),
      masterDataApi.prices(controller.signal),
      masterDataApi.units(controller.signal),
    ])
      .then(([nextCategories, nextPrices, nextUnits]) => {
        if (!active) return;
        setCategories(nextCategories);
        setPrices(nextPrices);
        setUnits(nextUnits);
        setPriceForm((current) => ({ ...current, categoryId: current.categoryId || nextCategories[0]?.id || "" }));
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
  const categoryById = useMemo(() => new Map(categories.map((item) => [item.id, item])), [categories]);
  const unitById = useMemo(() => new Map(units.map((item) => [item.id, item])), [units]);
  const query = search.trim().toLowerCase();
  const visibleCategories = categories.filter((item) => `${item.name} ${item.description ?? ""}`.toLowerCase().includes(query));
  const visiblePrices = prices.filter((item) => `${categoryById.get(item.categoryId)?.name ?? ""} ${unitById.get(item.unitId ?? "")?.name ?? "Harga umum"}`.toLowerCase().includes(query));
  const visibleUnits = units.filter((item) => `${item.name} ${item.address} ${item.contactPhone ?? ""}`.toLowerCase().includes(query));
  const activeCategoryCount = categories.filter((item) => item.status === "active").length;
  const activePriceCount = prices.filter((item) => item.status === "active").length;

  function resetForm() {
    setShowForm(false);
    setEditingCategory(null);
    setEditingUnit(null);
    setCategoryForm({ name: "", description: "" });
    setUnitForm({ name: "", address: "", contactPhone: "", operatingHours: emptyOperatingHours(), serviceStatus: "open", publicationStatus: "draft" });
    setPriceForm((current) => ({ ...current, pricePerKg: "", unitId: "", effectiveFrom: tomorrowDate() }));
    setActionError(null);
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setActionError(null);
    setSuccess(null);
    try {
      if (editingCategory) {
        await masterDataApi.updateCategory(editingCategory.id, categoryForm);
        setSuccess("Jenis sampah berhasil diperbarui.");
      } else {
        await masterDataApi.createCategory({ ...categoryForm, status: "active" });
        setSuccess("Jenis sampah berhasil ditambahkan.");
      }
      resetForm();
      reload();
    } catch (cause) {
      setActionError(userMessage(cause));
    } finally {
      setIsSaving(false);
    }
  }

  async function savePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setActionError(null);
    setSuccess(null);
    try {
      await masterDataApi.createPrice({
        categoryId: priceForm.categoryId,
        ...(priceForm.unitId ? { unitId: priceForm.unitId } : {}),
        pricePerKg: Number(priceForm.pricePerKg).toFixed(2),
        effectiveFrom: new Date(`${priceForm.effectiveFrom}T00:00:00`).toISOString(),
        status: "active",
        isSimulated: false,
      });
      setSuccess("Harga baru berhasil ditambahkan. Transaksi lama tetap memakai snapshot harga sebelumnya.");
      resetForm();
      reload();
    } catch (cause) {
      setActionError(userMessage(cause));
    } finally {
      setIsSaving(false);
    }
  }

  async function saveUnit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setActionError(null);
    setSuccess(null);
    try {
      const body = {
        ...unitForm,
        operatingHours: JSON.stringify(Object.fromEntries(Object.entries(unitForm.operatingHours).filter(([, hours]) => hours.trim()))),
        isSimulated: editingUnit?.isSimulated ?? false,
      };
      if (editingUnit) {
        await masterDataApi.updateUnit(editingUnit.id, body);
        setSuccess("Unit bank sampah berhasil diperbarui.");
      } else {
        await masterDataApi.createUnit(body);
        setSuccess("Unit bank sampah berhasil ditambahkan.");
      }
      resetForm();
      reload();
    } catch (cause) {
      setActionError(userMessage(cause));
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleCategory(category: MasterCategory) {
    setActionError(null);
    setSuccess(null);
    try {
      await masterDataApi.updateCategory(category.id, { status: category.status === "active" ? "inactive" : "active" });
      setSuccess(`Jenis sampah ${category.status === "active" ? "dinonaktifkan" : "diaktifkan"}.`);
      reload();
    } catch (cause) {
      setActionError(userMessage(cause));
    }
  }

  async function togglePrice(price: MasterPrice) {
    setActionError(null);
    setSuccess(null);
    try {
      await masterDataApi.updatePrice(price.id, { status: price.status === "active" ? "inactive" : "active" });
      setSuccess(`Harga berhasil ${price.status === "active" ? "dinonaktifkan" : "diaktifkan"}.`);
      reload();
    } catch (cause) {
      setActionError(userMessage(cause));
    }
  }

  async function toggleUnit(unit: MasterUnit) {
    setActionError(null);
    setSuccess(null);
    try {
      await masterDataApi.updateUnit(unit.id, { publicationStatus: unit.publicationStatus === "published" ? "unpublished" : "published" });
      setSuccess(`Publikasi unit berhasil ${unit.publicationStatus === "published" ? "disembunyikan" : "diterbitkan"}.`);
      reload();
    } catch (cause) {
      setActionError(userMessage(cause));
    }
  }

  function startCategoryEdit(category: MasterCategory) {
    setEditingCategory(category);
    setCategoryForm({ name: category.name, description: category.description ?? "" });
    setShowForm(true);
    setActionError(null);
  }

  function startUnitEdit(unit: MasterUnit) {
    setEditingUnit(unit);
    setUnitForm({
      name: unit.name,
      address: unit.address ?? "",
      contactPhone: unit.contactPhone ?? "",
      operatingHours: readOperatingHours(unit.operatingHours),
      serviceStatus: unit.serviceStatus,
      publicationStatus: unit.publicationStatus,
    });
    setShowForm(true);
    setActionError(null);
  }

  function openCreateForm() {
    setMinEffectiveFrom(tomorrowDate());
    resetForm();
    setShowForm(true);
  }

  return (
<AdminShell active="data-master" search={search} onSearchChange={setSearch} searchPlaceholder="Cari data master">
      <div className="min-w-0 space-y-4">
            <header className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div><h1 className="text-[26px] font-bold leading-8 tracking-[-.5px] text-[#222824]">Data Master</h1><p className="mt-1 text-sm text-[#737b76]">Atur jenis sampah, harga yang berlaku, dan unit bank sampah.</p></div>
              <span className="rounded-full bg-[#e8f5ed] px-3 py-1 text-[11px] font-semibold text-[#16733d]">Perubahan harga tidak mengubah transaksi lama</span>
            </header>

            <section aria-label="Ringkasan data master" className="grid gap-3 sm:grid-cols-3">
              <Card className="rounded-2xl border-0 bg-white shadow-none"><CardContent className="p-4"><p className="text-xs text-[#747d77]">Jenis sampah aktif</p><p className="mt-1 text-2xl font-bold text-[#242b26]">{activeCategoryCount}</p></CardContent></Card>
              <Card className="rounded-2xl border-0 bg-white shadow-none"><CardContent className="p-4"><p className="text-xs text-[#747d77]">Harga aktif</p><p className="mt-1 text-2xl font-bold text-[#242b26]">{activePriceCount}</p></CardContent></Card>
              <Card className="rounded-2xl border-0 bg-white shadow-none"><CardContent className="p-4"><p className="text-xs text-[#747d77]">Unit bank sampah</p><p className="mt-1 text-2xl font-bold text-[#242b26]">{units.length}</p></CardContent></Card>
            </section>

            <Card className="rounded-[20px] border-0 bg-white shadow-none">
              <CardContent className="p-4 sm:p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2" role="tablist" aria-label="Jenis data master">
                    {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => { setTab(item.id); resetForm(); setSuccess(null); }} className={`min-h-10 rounded-full px-4 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#07873b] ${tab === item.id ? "bg-[#00d951] text-[#073b1e]" : "bg-[#f2f5f3] text-[#5c665f] hover:bg-[#e8eeea]"}`}>{item.label}</button>)}
                  </div>
                  <button type="button" onClick={openCreateForm} className={buttonClass}>＋ {tab === "categories" ? "Tambah jenis" : tab === "prices" ? "Tambah harga" : "Tambah unit"}</button>
                </div>

                {error ? <ErrorState title="Data master gagal dimuat" description={error} onRetry={reload} /> : isLoading ? <LoadingState label="Memuat data master…" /> : (
                  <>
                    {success ? <p role="status" className="mb-4 rounded-xl bg-[#eaf8ef] px-4 py-3 text-sm text-[#176b39]">{success}</p> : null}
                    {actionError ? <p role="alert" className="mb-4 rounded-xl bg-[#fff0ef] px-4 py-3 text-sm text-[#a33b35]">{actionError}</p> : null}

                    {showForm && tab === "categories" ? <FormPanel title={editingCategory ? "Ubah jenis sampah" : "Tambah jenis sampah"} onClose={resetForm}>
                      <form onSubmit={saveCategory} className="grid gap-4 sm:grid-cols-2">
                        <label className={labelClass}>Nama jenis sampah<input required maxLength={120} value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} className={inputClass} placeholder="Contoh: Plastik PET" /></label>
                        <label className={labelClass}>Deskripsi<input maxLength={500} value={categoryForm.description} onChange={(event) => setCategoryForm({ ...categoryForm, description: event.target.value })} className={inputClass} placeholder="Keterangan sampah yang diterima" /></label>
                        <div className="flex gap-2 sm:col-span-2"><button disabled={isSaving} className={buttonClass}>{isSaving ? "Menyimpan…" : "Simpan jenis"}</button><button type="button" onClick={resetForm} className={secondaryButtonClass}>Batal</button></div>
                      </form>
                    </FormPanel> : null}

                    {showForm && tab === "prices" ? <FormPanel title="Tambah harga berlaku" onClose={resetForm}>
                      <form onSubmit={savePrice} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <label className={labelClass}>Jenis sampah<select required value={priceForm.categoryId} onChange={(event) => setPriceForm({ ...priceForm, categoryId: event.target.value })} className={inputClass}>{categories.filter((item) => item.status === "active").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                        <label className={labelClass}>Berlaku untuk unit<select value={priceForm.unitId} onChange={(event) => setPriceForm({ ...priceForm, unitId: event.target.value })} className={inputClass}><option value="">Harga umum</option>{units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label>
                        <label className={labelClass}>Harga per kg (Rp)<input required type="number" min="0.01" step="0.01" value={priceForm.pricePerKg} onChange={(event) => setPriceForm({ ...priceForm, pricePerKg: event.target.value })} className={inputClass} placeholder="3000" /></label>
                        <label className={labelClass}>Mulai berlaku<input required type="date" min={minEffectiveFrom} value={priceForm.effectiveFrom} onChange={(event) => setPriceForm({ ...priceForm, effectiveFrom: event.target.value })} className={inputClass} /></label>
                        <p className="text-xs leading-5 text-[#6f7972] sm:col-span-2 lg:col-span-4">Harga baru dicatat sebagai riwayat harga. Jika unit dipilih, harga tersebut menjadi harga khusus unit. Transaksi yang sudah terjadi tetap memakai snapshot harganya.</p>
                        <div className="flex gap-2 sm:col-span-2 lg:col-span-4"><button disabled={isSaving || !categories.some((item) => item.status === "active")} className={buttonClass}>{isSaving ? "Menyimpan…" : "Simpan harga"}</button><button type="button" onClick={resetForm} className={secondaryButtonClass}>Batal</button></div>
                      </form>
                    </FormPanel> : null}

                    {showForm && tab === "units" ? <FormPanel title={editingUnit ? "Ubah unit bank sampah" : "Tambah unit bank sampah"} onClose={resetForm}>
                      <form onSubmit={saveUnit} className="grid gap-4 sm:grid-cols-2">
                        <label className={labelClass}>Nama unit<input required maxLength={150} value={unitForm.name} onChange={(event) => setUnitForm({ ...unitForm, name: event.target.value })} className={inputClass} placeholder="Nama bank sampah unit" /></label>
                        <label className={labelClass}>Nomor kontak<input value={unitForm.contactPhone} onChange={(event) => setUnitForm({ ...unitForm, contactPhone: event.target.value })} className={inputClass} placeholder="08xxxxxxxxxx" /></label>
                        <label className={`${labelClass} sm:col-span-2`}>Alamat<textarea required rows={2} value={unitForm.address} onChange={(event) => setUnitForm({ ...unitForm, address: event.target.value })} className={`${inputClass} py-3`} placeholder="Alamat lengkap unit" /></label>
                        <fieldset className="sm:col-span-2"><legend className={labelClass}>Jam operasional mingguan</legend><div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{operatingDays.map(([key, day]) => <label key={key} className={labelClass}>{day}<input value={unitForm.operatingHours[key] ?? ""} onChange={(event) => setUnitForm({ ...unitForm, operatingHours: { ...unitForm.operatingHours, [key]: event.target.value } })} className={inputClass} placeholder="08:00-17:00 / Tutup" /></label>)}</div><p className="mt-2 text-[11px] font-normal text-[#78817b]">Isi jam buka atau tulis “Tutup”; hari tanpa jadwal dibiarkan kosong.</p></fieldset>
                        <label className={labelClass}>Status layanan<select value={unitForm.serviceStatus} onChange={(event) => setUnitForm({ ...unitForm, serviceStatus: event.target.value as MasterUnit["serviceStatus"] })} className={inputClass}><option value="open">Buka</option><option value="closed">Tutup</option><option value="temporarily_closed">Tutup sementara</option></select></label>
                        <label className={labelClass}>Publikasi unit<select value={unitForm.publicationStatus} onChange={(event) => setUnitForm({ ...unitForm, publicationStatus: event.target.value as MasterUnit["publicationStatus"] })} className={inputClass}><option value="draft">Draf</option><option value="published">Dipublikasikan</option><option value="unpublished">Tidak dipublikasikan</option></select></label>
                        <p className="self-center text-xs text-[#6f7972]">Unit baru dianggap data operasional, bukan data simulasi.</p>
                        <div className="flex gap-2 sm:col-span-2"><button disabled={isSaving} className={buttonClass}>{isSaving ? "Menyimpan…" : "Simpan unit"}</button><button type="button" onClick={resetForm} className={secondaryButtonClass}>Batal</button></div>
                      </form>
                    </FormPanel> : null}

                    {tab === "categories" ? visibleCategories.length ? <div className="w-full min-w-0"><table className="w-full table-fixed text-left text-sm"><thead className="bg-[#f7f8f7] text-xs text-[#727a75]"><tr><th className="rounded-l-lg px-3 py-3">Jenis sampah</th><th className="px-3 py-3">Deskripsi</th><th className="px-3 py-3">Status</th><th className="rounded-r-lg px-3 py-3 text-right">Aksi</th></tr></thead><tbody>{visibleCategories.map((item) => <tr key={item.id} className="border-b border-[#eef0ee] last:border-0"><td className="px-3 py-4 font-semibold text-[#343b36]">{item.name}</td><td className="px-3 py-4 text-xs text-[#707873]">{item.description || "—"}</td><td className="px-3 py-4"><StatusPill active={item.status === "active"}>{item.status === "active" ? "Aktif" : "Nonaktif"}</StatusPill></td><td className="px-3 py-4"><div className="flex justify-end gap-2"><button type="button" onClick={() => startCategoryEdit(item)} className={secondaryButtonClass}>Ubah</button><button type="button" onClick={() => void toggleCategory(item)} className={secondaryButtonClass}>{item.status === "active" ? "Nonaktifkan" : "Aktifkan"}</button></div></td></tr>)}</tbody></table></div> : <EmptyState title={query ? "Jenis sampah tidak ditemukan" : "Belum ada jenis sampah"} description={query ? "Coba kata kunci lain." : "Tambahkan jenis sampah agar bisa dipakai pada setoran."} /> : null}

                    {tab === "prices" ? visiblePrices.length ? <div className="w-full min-w-0"><table className="w-full table-fixed text-left text-sm"><thead className="bg-[#f7f8f7] text-xs text-[#727a75]"><tr><th className="rounded-l-lg px-3 py-3">Jenis</th><th className="px-3 py-3">Cakupan</th><th className="px-3 py-3">Harga/kg</th><th className="px-3 py-3">Masa berlaku</th><th className="px-3 py-3">Status</th><th className="rounded-r-lg px-3 py-3 text-right">Aksi</th></tr></thead><tbody>{visiblePrices.map((item) => <tr key={item.id} className="border-b border-[#eef0ee] last:border-0"><td className="px-3 py-4 font-semibold text-[#343b36]">{categoryById.get(item.categoryId)?.name ?? "Jenis dihapus"}</td><td className="px-3 py-4 text-xs text-[#707873]">{item.unitId ? unitById.get(item.unitId)?.name ?? "Unit dihapus" : "Harga umum"}</td><td className="px-3 py-4 font-semibold text-[#343b36]">{formatRupiah(Number(item.pricePerKg))}</td><td className="px-3 py-4 text-xs text-[#707873]">{formatDate(item.effectiveFrom)}{item.effectiveTo ? ` – ${formatDate(item.effectiveTo)}` : " – seterusnya"}</td><td className="px-3 py-4"><div className="flex flex-col items-start gap-1"><StatusPill active={item.status === "active"}>{item.status === "active" ? "Aktif" : "Nonaktif"}</StatusPill>{item.isSimulated ? <span className="text-[10px] text-[#7a817d]">Simulasi</span> : null}</div></td><td className="px-3 py-4 text-right"><button type="button" onClick={() => void togglePrice(item)} className={secondaryButtonClass}>{item.status === "active" ? "Nonaktifkan" : "Aktifkan"}</button></td></tr>)}</tbody></table></div> : <EmptyState title={query ? "Harga tidak ditemukan" : "Belum ada harga"} description={query ? "Coba kata kunci lain." : "Tambahkan harga per kilogram untuk kategori sampah."} /> : null}

                    {tab === "units" ? visibleUnits.length ? <div className="grid gap-3 xl:grid-cols-2">{visibleUnits.map((unit) => <article key={unit.id} className="rounded-2xl border border-[#edf0ed] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-[#303832]">{unit.name}</h3><p className="mt-1 text-xs leading-5 text-[#727a75]">{unit.address || "Alamat belum diisi"}</p></div><StatusPill active={unit.publicationStatus === "published"}>{unit.publicationStatus === "published" ? "Dipublikasikan" : unit.publicationStatus === "draft" ? "Draf" : "Tidak dipublikasikan"}</StatusPill></div><div className="mt-3 grid gap-2 text-xs text-[#5e6861] sm:grid-cols-2"><p><strong className="text-[#424b45]">Kontak:</strong> {unit.contactPhone || "Belum ada"}</p><p><strong className="text-[#424b45]">Layanan:</strong> {unit.serviceStatus === "open" ? "Buka" : unit.serviceStatus === "closed" ? "Tutup" : "Tutup sementara"}</p><p className="sm:col-span-2"><strong className="text-[#424b45]">Jam:</strong> {formatOperatingHours(unit.operatingHours)}</p></div><div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0ed] pt-3"><span className="text-[10px] text-[#79817c]">{unit.isSimulated ? "Data simulasi" : "Data operasional"}</span><div className="flex gap-2"><button type="button" onClick={() => startUnitEdit(unit)} className={secondaryButtonClass}>Ubah</button><button type="button" onClick={() => void toggleUnit(unit)} className={secondaryButtonClass}>{unit.publicationStatus === "published" ? "Sembunyikan" : "Publikasikan"}</button></div></div></article>)}</div> : <EmptyState title={query ? "Unit tidak ditemukan" : "Belum ada unit bank sampah"} description={query ? "Coba kata kunci lain." : "Tambahkan unit agar nasabah dapat memilih lokasi setoran."} /> : null}
                  </>
                )}
              </CardContent>
            </Card>
          </div>
    </AdminShell>
  );
}
