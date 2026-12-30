import "server-only";
import { DEFAULT_POLICY } from "@/config/defaults";
import { col, db, getDoc, plain } from "@/lib/firebase/admin";
import { decrypt, encrypt, metaUserKey } from "@/lib/security/crypto";
import { subscribePage, unsubscribePage } from "@/lib/meta/facebook";
import { refreshInstagramToken, subscribeInstagram, unsubscribeInstagram } from "@/lib/meta/instagram";
import { GraphError } from "@/lib/meta/graph";
import type { Account, Platform } from "@/types";
import { audit, log } from "./log";
import { notify } from "./push";

export type StoredAccount = Account & { id: string };
interface TokenDoc { tenantId: string; ciphertext: string; metaUserId: string; connection: Account["connection"]; expiresAt: Date | null; status: string }

export const accountId = (p: Platform, externalId: string) => `${p}_${externalId}`;
const context = (tenantId: string, id: string) => `${tenantId}:${id}`;
const PENDING_MS = 3600000;

export interface FoundAccount {
  platform: Platform; externalId: string; name: string; username: string | null; connection: Account["connection"];
  linkedPageId: string | null; token: string; metaUserId: string; expiresAt: Date | null; canMessage?: boolean;
}

/** Saves what Meta returned, inactive until the user selects it. One Page belongs to one tenant at a time. */
export async function saveFound(tenantId: string, found: FoundAccount[]): Promise<{ saved: number; taken: number }> {
  let saved = 0, taken = 0;
  for (const f of found) {
    const id = accountId(f.platform, f.externalId), ref = col("accounts").doc(id);
    const ok = await db().runTransaction(async (tx) => {
      const s = await tx.get(ref);
      const cur = s.exists ? plain<Account>(s.data()) : null;
      const stale = cur?.status === "disconnected" || (cur?.status === "pending_selection" && +cur.updatedAt + PENDING_MS < Date.now());
      if (cur && cur.tenantId !== tenantId && !stale) return false;
      const mine = cur?.tenantId === tenantId ? cur : null;
      const now = new Date();
      const live = mine?.status === "active" || mine?.status === "needs_reconnect";
      tx.set(ref, {
        tenantId, platform: f.platform, externalId: f.externalId, name: f.name, username: f.username, connection: f.connection, linkedPageId: f.linkedPageId,
        status: live ? "active" : "pending_selection",
        // New accounts start in manual mode: nothing is published until someone decides so.
        automationEnabled: mine?.automationEnabled ?? true, mode: mine?.mode ?? "manual", categoryPolicy: mine?.categoryPolicy ?? DEFAULT_POLICY,
        minConfidence: mine?.minConfidence ?? 0.75, nestedComments: mine?.nestedComments ?? "review", webhookSubscribed: mine?.webhookSubscribed ?? false, connectedBy: metaUserKey(f.metaUserId),
        replyTemplate: mine?.replyTemplate ?? "", canMessage: f.canMessage ?? false,
        createdAt: mine?.createdAt ?? now, updatedAt: now,
      } satisfies Account);
      tx.set(col("tokens").doc(id), { tenantId, ciphertext: encrypt(f.token, context(tenantId, id)), metaUserId: f.metaUserId, connection: f.connection, expiresAt: f.expiresAt, status: "active", createdAt: now, updatedAt: now });
      return true;
    });
    if (ok) saved++; else taken++;
  }
  return { saved, taken };
}

export async function getToken(a: StoredAccount): Promise<string | null> {
  const t = await getDoc<TokenDoc>("tokens", a.id);
  if (!t || t.tenantId !== a.tenantId || (t.expiresAt && +t.expiresAt < Date.now())) return null;
  return decrypt(t.ciphertext, context(a.tenantId, a.id));
}

export async function listAccounts(tenantId: string): Promise<StoredAccount[]> {
  const s = await col("accounts").where("tenantId", "==", tenantId).limit(200).get();
  return s.docs.map((d) => ({ ...plain<Account>(d.data()), id: d.id })).filter((a) => a.status !== "disconnected");
}
export async function ownAccount(tenantId: string, id: string): Promise<StoredAccount | null> {
  const a = /^[a-z]+_[A-Za-z0-9_-]+$/.test(id) ? await getDoc<Account>("accounts", id) : null;
  return a?.tenantId === tenantId && a.status !== "disconnected" ? a : null;
}

/** Turns a found account on, inside the plan's account limit, and subscribes it to comment events. */
export async function activate(a: StoredAccount, maxAccounts: number): Promise<"ok" | "limit" | "no_token" | "subscribe_failed"> {
  const token = await getToken(a);
  if (!token) return "no_token";
  const ref = col("accounts").doc(a.id);
  const within = await db().runTransaction(async (tx) => {
    const live = await tx.get(col("accounts").where("tenantId", "==", a.tenantId).where("status", "in", ["active", "needs_reconnect"]));
    if (live.docs.filter((d) => d.id !== a.id).length >= maxAccounts) return false;
    tx.update(ref, { status: "active", refusedPosts: [], updatedAt: new Date() });
    return true;
  });
  if (!within) return "limit";
  try {
    if (a.connection === "instagram_login") await subscribeInstagram(a.externalId, token);
    else await subscribePage(a.linkedPageId ?? a.externalId, token);
    await ref.update({ webhookSubscribed: true, updatedAt: new Date() });
    return "ok";
  } catch (e) {
    log.warn("subscribe_failed", { account: a.id, error: e });
    await ref.update({ webhookSubscribed: false, updatedAt: new Date() });
    return "subscribe_failed";
  }
}

/** Deletes the token here even when Meta cannot be reached. */
export async function disconnect(a: StoredAccount, by: string) {
  try {
    const token = await getToken(a);
    if (token) {
      if (a.connection === "instagram_login") await unsubscribeInstagram(a.externalId, token);
      else {
        // A Page and its linked Instagram account share one subscription.
        const page = a.linkedPageId ?? a.externalId;
        const others = (await listAccounts(a.tenantId)).filter((x) => x.id !== a.id && x.status === "active" && x.connection === "facebook_login" && (x.linkedPageId ?? x.externalId) === page);
        if (!others.length) await unsubscribePage(page, token);
      }
    }
  } catch (e) { log.warn("unsubscribe_failed", { account: a.id, error: e }); }
  const b = db().batch();
  b.delete(col("tokens").doc(a.id));
  b.update(col("accounts").doc(a.id), { status: "disconnected", automationEnabled: false, webhookSubscribed: false, updatedAt: new Date() });
  await b.commit();
  await audit(a.tenantId, by, "account.disconnected", a.id);
}

export async function refreshTokens(limit = 20) {
  const soon = new Date(Date.now() + 15 * 864e5);
  const s = await col("tokens").where("connection", "==", "instagram_login").where("expiresAt", "<=", soon).limit(limit).get();
  for (const d of s.docs) {
    const a = await getDoc<Account>("accounts", d.id);
    if (!a || a.status !== "active") continue;
    const token = await getToken(a);
    try {
      if (!token) throw new GraphError("auth", null, null, "expired");
      const r = await refreshInstagramToken(token);
      await d.ref.update({ ciphertext: encrypt(r.token, context(a.tenantId, a.id)), expiresAt: r.expiresAt, updatedAt: new Date() });
    } catch (e) {
      log.warn("token_refresh_failed", { account: a.id, error: e });
      if (e instanceof GraphError && e.cls === "auth") {
        await col("accounts").doc(a.id).update({ status: "needs_reconnect", updatedAt: new Date() });
        await notify(a.tenantId, "reconnect", a.name);
      }
    }
  }
}
