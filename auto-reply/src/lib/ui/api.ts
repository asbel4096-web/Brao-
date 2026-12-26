"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error { constructor(public code: string, public status: number, public fields: string[] = []) { super(code); } }

/** Dates arrive as text. */
export type Json<T> = T extends Date ? string : T extends (infer U)[] ? Json<U>[] : T extends object ? { [K in keyof T]: Json<T[K]> } : T;

export async function api<T = { ok: true }>(path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { method: o.method ?? "GET", cache: "no-store", ...(o.body === undefined ? {} : { body: JSON.stringify(o.body), headers: { "content-type": "application/json" } }) });
  } catch { throw new ApiError("offline", 0); }
  const data = (await r.json().catch(() => null)) as (T & { error?: string; fields?: string[] }) | null;
  if (r.ok && data) return data;
  if (r.status === 401 && !path.includes("/auth/")) location.assign("/login");
  throw new ApiError(data?.error ?? "server_error", r.status, data?.fields);
}

/** A page left open on a desk stops asking after this long without a touch. */
const IDLE_MS = 5 * 60_000;
let touched = Date.now();
if (typeof window !== "undefined") for (const e of ["pointerdown", "pointermove", "keydown", "scroll", "focus"]) window.addEventListener(e, () => { touched = Date.now(); }, { passive: true, capture: true });

/** Loads a path, and loads it again every `every` milliseconds while the page is visible and in use. */
export function useApi<T>(path: string | null, every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!path);
  const latest = useRef(0);
  const load = useCallback(async (quiet = false) => {
    if (!path) return;
    const mine = ++latest.current;
    if (!quiet) setLoading(true);
    try {
      const d = await api<T>(path);
      if (mine === latest.current) { setData(d); setError(null); }
    } catch (e) {
      // A failed background refresh keeps what is on the screen.
      if (mine === latest.current && !quiet) setError(e as ApiError);
    } finally { if (mine === latest.current && !quiet) setLoading(false); }
  }, [path]);
  useEffect(() => { setData(null); setError(null); void load(); }, [load]);
  useEffect(() => {
    if (!every) return;
    let last = Date.now();
    const look = () => { if (document.visibilityState !== "visible" || Date.now() - touched > IDLE_MS || Date.now() - last < every) return; last = Date.now(); void load(true); };
    // Looks at the clock often, so that coming back to an old page refreshes it within seconds.
    const id = setInterval(look, 5000);
    return () => clearInterval(id);
  }, [every, load]);
  return { data, error, loading, reload: load, setData };
}
