import { request } from "@/lib/api";
import { getSupabase, isSupabaseEnabled } from "@/lib/supabase/client";

const useSupabase = isSupabaseEnabled && process.env.NEXT_PUBLIC_AUTH_PROVIDER !== "backend";

export interface MasterCategory {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  createdAt: string;
}

export interface MasterPrice {
  id: string;
  unitId: string | null;
  categoryId: string;
  pricePerKg: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: "active" | "inactive";
  isSimulated: boolean;
}

export interface MasterUnit {
  id: string;
  name: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  operatingHours: unknown;
  contactPhone: string | null;
  contactEmail: string | null;
  serviceStatus: "open" | "closed" | "temporarily_closed";
  publicationStatus: "draft" | "published" | "unpublished";
  isSimulated: boolean;
}

type Row = Record<string, unknown>;
const optStr = (...values: unknown[]): string | null => {
  const value = values.find((v) => v != null);
  return value == null ? null : String(value);
};

function mapCategory(r: Row): MasterCategory {
  return { id: String(r.id), name: String(r.name), description: optStr(r.description), status: r.status as MasterCategory["status"], createdAt: String(r.created_at ?? r.createdAt ?? "") };
}
function mapPrice(r: Row): MasterPrice {
  return { id: String(r.id), unitId: optStr(r.unit_id, r.unitId), categoryId: String(r.category_id ?? r.categoryId), pricePerKg: String(r.price_per_kg ?? r.pricePerKg), effectiveFrom: String(r.effective_from ?? r.effectiveFrom), effectiveTo: optStr(r.effective_to, r.effectiveTo), status: r.status as MasterPrice["status"], isSimulated: Boolean(r.is_simulated ?? r.isSimulated) };
}
function mapUnit(r: Row): MasterUnit {
  return { id: String(r.id), name: String(r.name), address: String(r.address), latitude: optStr(r.latitude), longitude: optStr(r.longitude), operatingHours: r.operating_hours ?? r.operatingHours ?? null, contactPhone: optStr(r.contact_phone, r.contactPhone), contactEmail: optStr(r.contact_email, r.contactEmail), serviceStatus: (r.service_status ?? r.serviceStatus) as MasterUnit["serviceStatus"], publicationStatus: (r.publication_status ?? r.publicationStatus) as MasterUnit["publicationStatus"], isSimulated: Boolean(r.is_simulated ?? r.isSimulated) };
}

export const masterDataApi = {
  categories: async (signal?: AbortSignal) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("waste_categories").select("id,name,description,status,created_at").order("name");
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapCategory);
    }
    return request<MasterCategory[]>("/waste-categories", { signal });
  },
  createCategory: async (body: { name: string; description: string; status: "active" | "inactive" }) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("waste_categories").insert({ name: body.name, description: body.description, status: body.status }).select("id,name,description,status,created_at").single();
      if (error) throw new Error(error.message);
      return mapCategory(data);
    }
    return request<MasterCategory>("/waste-categories", { method: "POST", body });
  },
  updateCategory: async (id: string, body: Partial<Pick<MasterCategory, "name" | "description" | "status">>) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("waste_categories").update(body).eq("id", id).select("id,name,description,status,created_at").single();
      if (error) throw new Error(error.message);
      return mapCategory(data);
    }
    return request<MasterCategory>(`/waste-categories/${id}`, { method: "PATCH", body });
  },
  prices: async (signal?: AbortSignal) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("waste_prices").select("id,unit_id,category_id,price_per_kg,effective_from,effective_to,status,is_simulated").order("effective_from", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapPrice);
    }
    return request<MasterPrice[]>("/waste-prices", { signal });
  },
  createPrice: async (body: { categoryId: string; unitId?: string; pricePerKg: string; effectiveFrom: string; status: "active"; isSimulated: boolean }) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("waste_prices").insert({ category_id: body.categoryId, unit_id: body.unitId ?? null, price_per_kg: body.pricePerKg, effective_from: body.effectiveFrom, status: body.status, is_simulated: body.isSimulated }).select("id,unit_id,category_id,price_per_kg,effective_from,effective_to,status,is_simulated").single();
      if (error) throw new Error(error.message);
      return mapPrice(data);
    }
    return request<MasterPrice>("/waste-prices", { method: "POST", body });
  },
  updatePrice: async (id: string, body: Partial<Pick<MasterPrice, "status">>) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("waste_prices").update({ status: body.status }).eq("id", id).select("id,unit_id,category_id,price_per_kg,effective_from,effective_to,status,is_simulated").single();
      if (error) throw new Error(error.message);
      return mapPrice(data);
    }
    return request<MasterPrice>(`/waste-prices/${id}`, { method: "PATCH", body });
  },
  units: async (signal?: AbortSignal) => {
    if (useSupabase) {
      const { data, error } = await getSupabase().from("bank_sampah_units").select("id,name,address,latitude,longitude,operating_hours,contact_phone,contact_email,service_status,publication_status,is_simulated").order("name");
      if (error) throw new Error(error.message);
      return (data ?? []).map(mapUnit);
    }
    return request<MasterUnit[]>("/units", { signal });
  },
  createUnit: async (body: { name: string; address: string; contactPhone: string; operatingHours: string; serviceStatus: MasterUnit["serviceStatus"]; publicationStatus: MasterUnit["publicationStatus"]; isSimulated: boolean }) => {
    if (useSupabase) {
      let hours: unknown = body.operatingHours;
      try { hours = JSON.parse(body.operatingHours); } catch { /* keep string */ }
      const { data, error } = await getSupabase().from("bank_sampah_units").insert({ name: body.name, address: body.address, contact_phone: body.contactPhone, operating_hours: hours, service_status: body.serviceStatus, publication_status: body.publicationStatus, is_simulated: body.isSimulated }).select("id,name,address,latitude,longitude,operating_hours,contact_phone,contact_email,service_status,publication_status,is_simulated").single();
      if (error) throw new Error(error.message);
      return mapUnit(data);
    }
    return request<MasterUnit>("/units", { method: "POST", body });
  },
  updateUnit: async (id: string, body: Partial<Pick<MasterUnit, "name" | "address" | "contactPhone" | "operatingHours" | "serviceStatus" | "publicationStatus">>) => {
    if (useSupabase) {
      const payload: Record<string, unknown> = {};
      if (body.name !== undefined) payload.name = body.name;
      if (body.address !== undefined) payload.address = body.address;
      if (body.contactPhone !== undefined) payload.contact_phone = body.contactPhone;
      if (body.serviceStatus !== undefined) payload.service_status = body.serviceStatus;
      if (body.publicationStatus !== undefined) payload.publication_status = body.publicationStatus;
      if (body.operatingHours !== undefined) { try { payload.operating_hours = JSON.parse(String(body.operatingHours)); } catch { payload.operating_hours = body.operatingHours; } }
      const { data, error } = await getSupabase().from("bank_sampah_units").update(payload).eq("id", id).select("id,name,address,latitude,longitude,operating_hours,contact_phone,contact_email,service_status,publication_status,is_simulated").single();
      if (error) throw new Error(error.message);
      return mapUnit(data);
    }
    return request<MasterUnit>(`/units/${id}`, { method: "PATCH", body });
  },
};
