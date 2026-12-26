import "server-only";
import { adminAuth, col, db } from "@/lib/firebase/admin";
import { HttpError } from "@/lib/security/http";
import type { Actor, Member } from "@/lib/security/session";
import { audit } from "./log";

/**
 * Deletes a person's access here. The last owner of a business must delete its data or name another owner first,
 * so a business with live accounts is never left with nobody in charge.
 */
export async function deletePerson(actor: Actor): Promise<{ signInDeleted: boolean }> {
  const mine = await col("members").where("uid", "==", actor.uid).where("status", "==", "active").get();
  for (const d of mine.docs) {
    const m = d.data() as Member;
    if (m.role !== "tenant_owner") continue;
    const [owners, accounts] = await Promise.all([
      col("members").where("tenantId", "==", m.tenantId).where("role", "==", "tenant_owner").where("status", "==", "active").get(),
      col("accounts").where("tenantId", "==", m.tenantId).where("status", "in", ["active", "needs_reconnect"]).limit(1).get(),
    ]);
    if (owners.size < 2 && !accounts.empty) throw new HttpError(409, "last_owner");
  }
  const devices = await col("devices").where("uid", "==", actor.uid).get();
  const b = db().batch();
  for (const d of [...mine.docs, ...devices.docs]) b.delete(d.ref);
  await b.commit();
  for (const d of mine.docs) await audit((d.data() as Member).tenantId, actor.uid, "member.removed");
  // The same sign-in may belong to a Bratsho Car customer. That account is never touched from here.
  const shared = (await db().collection("users").doc(actor.uid).get()).exists;
  if (shared) await adminAuth().revokeRefreshTokens(actor.uid); else await adminAuth().deleteUser(actor.uid);
  return { signInDeleted: !shared };
}
