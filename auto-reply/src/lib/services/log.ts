import "server-only";
import { col } from "@/lib/firebase/admin";

const SECRET = /(EAA[A-Za-z0-9]{10,}|IG[A-Za-z0-9_-]{30,}|sk-[A-Za-z0-9_-]{10,}|AIza[A-Za-z0-9_-]{20,}|-----BEGIN[\s\S]+?-----END[^-]+-----|(access_token|client_secret|appsecret_proof|fb_exchange_token|code)=[^&\s"]+)/g;
export const redact = (s: string) => s.replace(SECRET, "[hidden]");

function line(level: "info" | "warn" | "error", event: string, data: Record<string, unknown>) {
  const clean = JSON.stringify({ level, event, ...data }, (_, v) => (v instanceof Error ? `${v.name}: ${v.message}` : v));
  console[level](redact(clean));
}
export const log = {
  info: (e: string, d: Record<string, unknown> = {}) => line("info", e, d),
  warn: (e: string, d: Record<string, unknown> = {}) => line("warn", e, d),
  error: (e: string, d: Record<string, unknown> = {}) => line("error", e, d),
};

/** Audit record shown on the Security page. Never put comment text or tokens in `detail`. */
export async function audit(tenantId: string, actor: string, action: string, target = "", detail: Record<string, unknown> = {}) {
  const now = new Date();
  await col("logs").add({ tenantId, type: "audit", actor, action, target, detail, status: "recorded", createdAt: now, updatedAt: now, expireAt: new Date(+now + 365 * 864e5) });
}
