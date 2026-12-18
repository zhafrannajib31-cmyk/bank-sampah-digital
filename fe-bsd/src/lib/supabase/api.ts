import { getSupabase } from "./client";

export async function sbRpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function sbSelect<T>(table: string, select = "*") {
  const { data, error } = await getSupabase().from(table).select(select);
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}
