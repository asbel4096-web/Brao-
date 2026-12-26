import "server-only";
import { getMessaging } from "firebase-admin/messaging";
import { adminApp, col, db, plain } from "@/lib/firebase/admin";
import { env, usingEmulator } from "@/lib/env";
import { allow } from "@/lib/security/rate-limit";
import { sha256 } from "@/lib/security/crypto";
import { atLeast, roleIn } from "@/lib/security/session";
import type { Lang } from "@/types";
import { log } from "./log";

interface Device { uid: string; tenantId: string; token: string; platform: "android" | "ios"; lang: Lang }
const DAYS_60 = 60 * 864e5;
const deviceId = (token: string) => sha256(token).slice(0, 40);

export async function saveDevice(uid: string, d: { token: string; tenant: string; platform: Device["platform"]; lang: Lang }) {
  const now = new Date();
  // One document for a phone: a new person signing in on it replaces the previous one.
  await col("devices").doc(deviceId(d.token)).set({ uid, tenantId: d.tenant, token: d.token, platform: d.platform, lang: d.lang, updatedAt: now, expireAt: new Date(+now + DAYS_60) });
}
export async function forgetDevice(uid: string, token: string) {
  const ref = col("devices").doc(deviceId(token));
  await db().runTransaction(async (tx) => { if ((await tx.get(ref)).data()?.uid === uid) tx.delete(ref); });
}

export type PushKind = "review" | "failed" | "reconnect";
const TEXT: Record<PushKind, Record<Lang, (name: string) => [string, string]>> = {
  review: { ar: (n) => ["تعليق ينتظر قرارك", `على حساب ${n}. افتح التطبيق للرد.`], en: (n) => ["A comment is waiting for you", `On ${n}. Open the app to answer.`] },
  failed: { ar: (n) => ["لم يُنشر رد", `على حساب ${n}. افتح التطبيق لمعرفة السبب.`], en: (n) => ["A reply was not published", `On ${n}. Open the app to see why.`] },
  reconnect: { ar: (n) => ["الحساب يحتاج إعادة ربط", `توقف الرد على حساب ${n}.`], en: (n) => ["An account needs reconnecting", `Replies stopped on ${n}.`] },
};
const OPENS: Record<PushKind, string> = { review: "/comments?show=pending", failed: "/comments?show=failed", reconnect: "/accounts" };

export type Sender = (messages: { token: string; title: string; body: string; route: string; tenant: string }[]) => Promise<(string | null)[]>;
/** Returns, for each message, null when it went out and otherwise Google's error code. */
const viaGoogle: Sender = async (list) => (await getMessaging(adminApp()).sendEach(list.map((m) => ({
  token: m.token, notification: { title: m.title, body: m.body }, data: { route: m.route, tenant: m.tenant },
  android: { priority: "high" as const, notification: { channelId: "replies" } }, apns: { payload: { aps: { sound: "default" } } },
})))).responses.map((r) => (r.success ? null : r.error?.code ?? "unknown"));

/**
 * Tells the phones of the people who can act. The customer's words are never part of a notification.
 * A failure here never disturbs a reply. At most one notification of a kind goes out per business and minute.
 */
export async function notify(tenantId: string, kind: PushKind, accountName: string, send: Sender = viaGoogle): Promise<number> {
  try {
    if (send === viaGoogle && (usingEmulator() || !env.pushEnabled())) return 0;
    const s = await col("devices").where("tenantId", "==", tenantId).limit(200).get();
    if (s.empty || !(await allow(`push:${kind}:${tenantId}`, 1))) return 0;
    const admins = env.superAdmins(), roles = new Map<string, boolean>(), min = kind === "reconnect" ? "tenant_admin" : "moderator";
    const all = s.docs.map((d) => ({ ref: d.ref, ...plain<Device>(d.data()) }));
    // The role is read now: a person removed from the team hears nothing more.
    for (const uid of new Set(all.map((d) => d.uid))) {
      const r = await roleIn({ uid, email: null, emailVerified: false, superAdmin: admins.includes(uid) }, tenantId);
      roles.set(uid, !!r && atLeast(r, min));
    }
    const to = all.filter((d) => roles.get(d.uid));
    if (!to.length) return 0;
    const results = await send(to.map((d) => { const [title, body] = TEXT[kind][d.lang](accountName); return { token: d.token, title, body, route: OPENS[kind], tenant: tenantId }; }));
    const dead = to.filter((_, i) => ["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(results[i] ?? ""));
    await Promise.all(dead.map((d) => d.ref.delete()));
    const other = results.filter((r) => r && !/registration/.test(r));
    if (other.length) log.warn("push_refused", { kind, codes: [...new Set(other)] });
    return results.filter((r) => r === null).length;
  } catch (error) { log.warn("push_failed", { kind, error }); return 0; }
}
