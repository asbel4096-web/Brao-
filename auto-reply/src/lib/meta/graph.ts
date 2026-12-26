import "server-only";
import { env } from "@/lib/env";
import { hmacHex } from "@/lib/security/crypto";

export type GraphHost = "graph.facebook.com" | "graph.instagram.com";
/**
 * transient: Meta said "later", nothing was done, safe to repeat
 * auth:      token expired, revoked or missing a permission; a person must reconnect
 * permanent: repeating will not help
 * unknown:   no answer; the request may have succeeded, so it is never repeated automatically
 */
export type GraphErrorClass = "transient" | "auth" | "permanent" | "unknown";

export class GraphError extends Error {
  /** `detail` is Meta's own text. It may repeat what was sent, so clean it before writing it anywhere. */
  constructor(public cls: GraphErrorClass, public code: number | null, public status: number | null, message: string, public detail = "") { super(message); }
}

// https://developers.facebook.com/docs/graph-api/guides/error-handling
const TRANSIENT = new Set([1, 2, 4, 17, 32, 341, 368, 613]);
export function classify(code: number | null, status: number): GraphErrorClass {
  if (code === 190 || code === 10 || code === 102 || (code !== null && code >= 200 && code <= 299)) return "auth";
  if (code !== null && TRANSIENT.has(code)) return "transient";
  if (status === 429) return "transient";
  // A 5xx without a Meta error code says nothing about whether the write happened.
  if (status >= 500 && code === null) return "unknown";
  return "permanent";
}

export interface GraphRequest {
  host: GraphHost;
  method?: "GET" | "POST" | "DELETE";
  /** without version; unversioned paths start with "/" */
  path: string;
  token?: string;
  params?: Record<string, string>;
  timeoutMs?: number;
}

export async function graph<T>(r: GraphRequest): Promise<T> {
  const method = r.method ?? "GET";
  if (!/^\/?[A-Za-z0-9_\-/]+$/.test(r.path)) throw new GraphError("permanent", null, null, "Invalid Graph path");
  const url = new URL(r.path.startsWith("/") ? `https://${r.host}${r.path}` : `https://${r.host}/${env.graphVersion()}/${r.path}`);
  const params = new URLSearchParams(r.params);
  if (r.token) {
    params.set("access_token", r.token);
    if (r.host === "graph.facebook.com") params.set("appsecret_proof", hmacHex(env.facebookApp().secret, r.token));
  }
  if (method !== "POST") url.search = params.toString();
  return request<T>(url, { method, body: method === "POST" ? params : undefined }, r.timeoutMs);
}

export async function request<T>(url: URL | string, init: RequestInit, timeoutMs = 10000): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    // The original error can contain the URL, and with it the token.
    throw new GraphError("unknown", null, null, "No answer from Meta");
  }
  const text = await res.text().catch(() => "");
  let data: unknown = null;
  try { data = JSON.parse(text); } catch { /* handled below */ }
  const err = (data as { error?: { code?: number; message?: string } } | null)?.error;
  if (!res.ok || err) {
    const code = typeof err?.code === "number" ? err.code : null;
    throw new GraphError(classify(code, res.status), code, res.status, `Meta error ${code ?? res.status}`, String(err?.message ?? ""));
  }
  if (data === null || typeof data !== "object") throw new GraphError("unknown", null, res.status, "Unreadable answer from Meta");
  return data as T;
}
