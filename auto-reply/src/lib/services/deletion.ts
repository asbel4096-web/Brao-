import "server-only";
import { col, COL, db } from "@/lib/firebase/admin";
import { metaUserKeys, randomId } from "@/lib/security/crypto";
import { disconnect, type StoredAccount } from "./accounts";
import { plain } from "@/lib/firebase/admin";
import type { Account } from "@/types";

type Name = keyof typeof COL;

async function purge(name: Name, field: string, value: string) {
  for (;;) {
    const s = await col(name).where(field, "==", value).limit(300).get();
    if (s.empty) return;
    const b = db().batch();
    s.docs.forEach((d) => b.delete(d.ref));
    await b.commit();
  }
}

/** Removes everything an account produced. */
export async function deleteAccountData(accountId: string) {
  const ids = (await col("comments").where("accountId", "==", accountId).select().get()).docs.map((d) => d.id);
  for (let i = 0; i < ids.length; i += 300) {
    const b = db().batch();
    ids.slice(i, i + 300).forEach((id) => b.delete(col("queue").doc(id)));
    await b.commit();
  }
  await purge("comments", "accountId", accountId);
  await purge("posts", "accountId", accountId);
  await purge("postSettings", "accountId", accountId);
}

/** Everything the tenant owns except its billing counters and the record that the deletion happened. */
export async function deleteTenantData(tenantId: string, by: string) {
  const s = await col("accounts").where("tenantId", "==", tenantId).get();
  for (const d of s.docs) {
    const a = { ...plain<Account>(d.data()), id: d.id };
    if (a.status !== "disconnected") await disconnect(a, by);
  }
  for (const n of ["comments", "queue", "posts", "postSettings", "tokens", "rules", "aiCache", "accounts", "logs"] as Name[]) await purge(n, "tenantId", tenantId);
}

/** Meta's deletion callback: a person removed the app and asked for their data to be deleted. */
export async function deleteMetaUser(metaUserId: string): Promise<string> {
  const code = randomId(12).replace(/[^A-Za-z0-9]/g, "x");
  const now = new Date();
  const ref = col("logs").doc(`deletion_${code}`);
  await ref.set({ tenantId: null, type: "deletion", status: "in_progress", createdAt: now, updatedAt: now });
  // The token goes when an account is disconnected; connectedBy stays, so older data is found as well.
  const [tokens, accounts] = await Promise.all([col("tokens").where("metaUserId", "==", metaUserId).get(), col("accounts").where("connectedBy", "in", metaUserKeys(metaUserId)).get()]);
  for (const id of new Set([...tokens.docs, ...accounts.docs].map((d) => d.id))) {
    const a = await col("accounts").doc(id).get();
    if (a.exists) {
      const account: StoredAccount = { ...plain<Account>(a.data()), id: a.id };
      if (account.status !== "disconnected") await disconnect(account, "meta");
      await deleteAccountData(account.id);
      await a.ref.delete();
    }
    await col("tokens").doc(id).delete();
  }
  await ref.update({ status: "completed", updatedAt: new Date() });
  return code;
}

/** Retention: runs from the scheduled sweep. */
export async function purgeExpired(limit = 200): Promise<number> {
  let n = 0;
  for (const name of ["comments", "posts", "aiCache", "rateLimits", "logs", "devices"] as Name[]) {
    const s = await col(name).where("expireAt", "<=", new Date()).limit(limit).get();
    if (s.empty) continue;
    const b = db().batch();
    s.docs.forEach((d) => { b.delete(d.ref); if (name === "comments") b.delete(col("queue").doc(d.id)); });
    await b.commit();
    n += s.size;
  }
  return n;
}
