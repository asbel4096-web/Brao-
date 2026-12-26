import "server-only";
import { env } from "@/lib/env";
import { graph } from "./graph";

/** The only objects this app ever registers. WhatsApp has its own setup and is never touched. */
const WANTED = [{ object: "page", field: "feed" }, { object: "instagram", field: "comments" }] as const;
export type WebhookObject = (typeof WANTED)[number]["object"];
export interface WebhookState { object: WebhookObject; state: "ready" | "missing" | "other_address" }

const PATH = "/api/meta/webhooks";
type Row = { object: string; callback_url?: string; active?: boolean; fields?: (string | { name: string })[] };

// https://developers.facebook.com/docs/graph-api/reference/app/subscriptions
const appToken = () => { const a = env.facebookApp(); return `${a.id}|${a.secret}`; };

function callbackUrl() {
  const u = new URL(env.baseUrl() + PATH);
  const key = env.protectionBypass();
  // Meta cannot send headers of our choice, so Vercel's key for a protected preview goes in the address.
  if (key) u.searchParams.set("x-vercel-protection-bypass", key);
  return u.toString();
}

function isOurs(address: string | undefined) {
  try { const u = new URL(address ?? ""); return u.origin === new URL(env.baseUrl()).origin && u.pathname === PATH; } catch { return false; }
}

const rows = async () => (await graph<{ data?: Row[] }>({ host: "graph.facebook.com", path: `${env.facebookApp().id}/subscriptions`, token: appToken() })).data ?? [];

/** Says only whether each object is set up. The address holds a key, so it never leaves the server. */
export async function webhookStates(): Promise<WebhookState[]> {
  const all = await rows();
  return WANTED.map(({ object, field }) => {
    const r = all.find((x) => x.object === object);
    if (!r?.callback_url) return { object, state: "missing" };
    if (!isOurs(r.callback_url)) return { object, state: "other_address" };
    const has = (r.fields ?? []).some((f) => (typeof f === "string" ? f : f.name) === field);
    return { object, state: has && r.active !== false ? "ready" : "missing" };
  });
}

/** Registers what is missing. An object that already points somewhere else is left as it is. */
export async function registerWebhooks(): Promise<WebhookState[]> {
  const before = await webhookStates();
  for (const { object, field } of WANTED) {
    if (before.find((s) => s.object === object)?.state === "other_address") continue;
    // Meta calls our address with the verify token before it accepts.
    await graph({
      host: "graph.facebook.com", method: "POST", path: `${env.facebookApp().id}/subscriptions`, token: appToken(), timeoutMs: 25000,
      params: { object, callback_url: callbackUrl(), fields: field, include_values: "true", verify_token: env.webhookVerifyToken() },
    });
  }
  return webhookStates();
}
