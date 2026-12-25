import "server-only";
import { col, db, plain } from "@/lib/firebase/admin";
import { sha256 } from "@/lib/security/crypto";
import { memberId, type Actor, type Member } from "@/lib/security/session";
import type { Role } from "@/types";

const inviteId = (tenantId: string, email: string) => `${tenantId}_inv-${sha256(email.toLowerCase()).slice(0, 32)}`;

export async function listMembers(tenantId: string) {
  const s = await col("members").where("tenantId", "==", tenantId).limit(100).get();
  return s.docs.map((d) => ({ ...plain<Member & { createdAt: Date }>(d.data()), id: d.id })).filter((m) => m.status !== "removed");
}
export async function invite(tenantId: string, email: string, role: Role) {
  const now = new Date();
  await col("members").doc(inviteId(tenantId, email)).set({ tenantId, uid: null, email: email.toLowerCase(), role, status: "invited", createdAt: now, updatedAt: now });
}
/** An invitation opens only for the person who has proved they own the invited email address. */
export async function acceptInvites(actor: Actor) {
  if (!actor.email || !actor.emailVerified) return;
  const s = await col("members").where("email", "==", actor.email.toLowerCase()).where("status", "==", "invited").limit(20).get();
  for (const d of s.docs) {
    const m = d.data() as Member;
    await db().runTransaction(async (tx) => {
      const inv = await tx.get(d.ref);
      if (!inv.exists || inv.data()?.status !== "invited") return;
      const now = new Date();
      tx.set(col("members").doc(memberId(m.tenantId, actor.uid)), { tenantId: m.tenantId, uid: actor.uid, email: m.email, role: m.role, status: "active", createdAt: now, updatedAt: now });
      tx.delete(d.ref);
    });
  }
}
export async function membershipsOf(uid: string): Promise<Member[]> {
  const s = await col("members").where("uid", "==", uid).where("status", "==", "active").limit(50).get();
  return s.docs.map((d) => plain<Member>(d.data()));
}
