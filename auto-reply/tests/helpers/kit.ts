import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { vi } from "vitest";
import { DEFAULT_POLICY } from "@/config/defaults";
import { adminAuth, col, COL, db } from "@/lib/firebase/admin";
import { encrypt } from "@/lib/security/crypto";
import { createTenant } from "@/lib/services/tenants";
import type { Account, CommentDoc, Role } from "@/types";
import { jar, runBackground } from "./next-mock";
import * as webhook from "@/app/api/meta/webhooks/route";
import * as session from "@/app/api/auth/session/route";

const FS = `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-auto-reply/databases/(default)/documents`;
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
export const realFetch = globalThis.fetch;
export const BASE = "http://localhost:3100";

export async function reset() {
  vi.unstubAllGlobals(); jar.clear();
  await realFetch(FS, { method: "DELETE" });
  await realFetch(`${AUTH}/emulator/v1/projects/demo-auto-reply/accounts`, { method: "DELETE", headers: { Authorization: "Bearer owner" } });
  await db().collection("listings").doc("listing001").set({ title: "هيونداي سوناتا 2016", brand: "هيونداي", model: "سوناتا", year: 2016, price: 33000, city: "طرابلس", phone: "0911111111", status: "approved", ownerId: "someone" });
}

export interface Call { url: string; method: string; body: string }
/** Stands in for Meta and the AI provider. Any address not listed here fails the test. */
export function fakeInternet(o: { reply?: () => Response | Promise<Response>; ai?: () => Response; post?: string; other?: (url: string) => Response | null } = {}) {
  const calls: Call[] = [];
  let n = 0;
  vi.stubGlobal("fetch", async (input: URL | string | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith("http://127.0.0.1")) return realFetch(input, init);
    calls.push({ url, method: init?.method ?? "GET", body: String(init?.body ?? "") });
    const special = o.other?.(url);
    if (special) return special;
    if (/subscribed_apps/.test(url)) return Response.json({ success: true });
    if (url === "https://api.anthropic.com/v1/messages" && o.ai) return o.ai();
    if (init?.method === "POST" && /graph\.(facebook|instagram)\.com\/v27\.0\/[^/]+\/(comments|replies)$/.test(url)) return o.reply ? o.reply() : Response.json({ id: `reply_${++n}` });
    if (/fields=(message|caption)/.test(url)) return Response.json({ message: o.post ?? "", caption: o.post ?? "", permalink_url: "https://www.facebook.com/x", permalink: "https://www.instagram.com/p/x" });
    throw new Error(`Unexpected request to ${url.split("?")[0]}`);
  });
  return { calls, replies: () => calls.filter((c) => c.method === "POST" && /\/(comments|replies)$/.test(c.url)), ai: () => calls.filter((c) => c.url.includes("anthropic")) };
}
export const aiSays = (a: object) => () => Response.json({ content: [{ type: "text", text: JSON.stringify({ intent: "vehicle_details", language: "ar", confidence: 0.95, reply: "أهلاً بك، نعم مناسبة.", needs_human: false, ...a }) }], stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 100 } });

export async function tenant(id: string, planId = "enterprise") {
  await createTenant({ id, name: `Tenant ${id}`, planId, ownerEmail: `${id}@example.com`, listingSource: "bratsho_car" });
  await col("settings").doc(id).update({ ai: { enabled: true, dailyLimitUsd: 1, monthlyLimitUsd: 5 } });
  await col("prompts").doc(id).update({ phone: "0912345678", appUrl: "https://www.bratshocar.com/app" });
}
export async function account(tenantId: string, externalId: string, o: Partial<Account> = {}) {
  const now = new Date(), platform = o.platform ?? "facebook", id = `${platform}_${externalId}`;
  await col("accounts").doc(id).set({ tenantId, platform, externalId, name: `Page ${externalId}`, username: null, connection: "facebook_login", linkedPageId: null, status: "active", automationEnabled: true, mode: "hybrid", categoryPolicy: DEFAULT_POLICY, minConfidence: 0.75, nestedComments: "review", webhookSubscribed: true, connectedBy: null, createdAt: now, updatedAt: now, ...o });
  await col("tokens").doc(id).set({ tenantId, ciphertext: encrypt(`PAGE-TOKEN-${externalId}`, `${tenantId}:${id}`), metaUserId: `meta-${tenantId}`, connection: o.connection ?? "facebook_login", expiresAt: null, status: "active" });
  return id;
}

export const fbEvent = (page: string, comment: string, text: string, o: object = {}) => ({ object: "page", entry: [{ id: page, time: 1, changes: [{ field: "feed", value: { item: "comment", verb: "add", comment_id: comment, post_id: `${page}_post`, parent_id: `${page}_post`, from: { id: "customer1", name: "علي" }, message: text, created_time: Math.floor(Date.now() / 1000), ...o } }] }] });
export const igEvent = (ig: string, comment: string, text: string) => ({ object: "instagram", entry: [{ id: ig, time: Math.floor(Date.now() / 1000), changes: [{ field: "comments", value: { id: comment, from: { id: "customer2", username: "salem" }, text, media: { id: `${ig}media` } } }] }] });

export async function deliver(payload: object, o: { secret?: string; wait?: boolean } = {}) {
  const raw = JSON.stringify(payload);
  const res = await webhook.POST(new NextRequest(`${BASE}/api/meta/webhooks`, { method: "POST", body: raw, headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", o.secret ?? "test-fb-secret").update(raw).digest("hex")}` } }));
  if (o.wait !== false) await runBackground();
  return res;
}
export const comment = async (id: string) => (await col("comments").doc(id).get()).data() as CommentDoc | undefined;

/** Signs in through the real session route, using the Auth emulator. */
export async function signIn(uid: string, email = `${uid}@example.com`, verified = true) {
  try { await adminAuth().createUser({ uid, email, emailVerified: verified, password: "test-only-pass" }); } catch { /* exists */ }
  const r = await realFetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "test-only-pass", returnSecureToken: true }) });
  const { idToken } = (await r.json()) as { idToken: string };
  jar.clear();
  return session.POST(req("POST", "/api/auth/session", { idToken }));
}
export async function member(tenantId: string, uid: string, role: Role) {
  await col("members").doc(`${tenantId}_${uid}`).set({ tenantId, uid, email: `${uid}@example.com`, role, status: "active", createdAt: new Date(), updatedAt: new Date() });
}
export const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(BASE + path, { method, headers: { ...(method === "GET" ? {} : { origin: BASE }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

type Handler = (r: NextRequest, s: { params: Promise<Record<string, string>> }) => Promise<Response>;
export async function call(h: unknown, method: string, params: Record<string, string> = {}, body?: unknown, path = "/api/x", headers?: Record<string, string>) {
  const res = await (h as Handler)(req(method, path, body, headers), { params: Promise.resolve(params) });
  return { status: res.status, data: (await res.json().catch(() => null)) as Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
}
export { col, COL, db, jar, runBackground };
