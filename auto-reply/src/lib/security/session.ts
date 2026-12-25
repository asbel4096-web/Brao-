import "server-only";
import { cookies } from "next/headers";
import { adminAuth, db, getDoc } from "@/lib/firebase/admin";
import { env } from "@/lib/env";
import { ROLES, type Role } from "@/types";

export const SESSION_COOKIE = "__session";
export const SESSION_MS = 5 * 24 * 3600 * 1000;

export interface Actor { uid: string; email: string | null; emailVerified: boolean; superAdmin: boolean }

/** The existing platform's ban also applies here (read only). */
export async function isBanned(uid: string): Promise<boolean> {
  const u = (await db().collection("users").doc(uid).get()).data();
  return u?.banned === true || u?.deleted === true;
}

export async function getActor(): Promise<Actor | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const d = await adminAuth().verifySessionCookie(token, true);
    if (await isBanned(d.uid)) return null;
    return { uid: d.uid, email: d.email ?? null, emailVerified: d.email_verified === true, superAdmin: env.superAdmins().includes(d.uid) };
  } catch { return null; }
}

export interface Member { tenantId: string; uid: string | null; email: string; role: Role; status: "active" | "invited" | "removed" }
export const memberId = (tenantId: string, uid: string) => `${tenantId}_${uid}`;

/** The caller's role in this tenant, always read from the database. */
export async function roleIn(actor: Actor, tenantId: string): Promise<Role | null> {
  if (actor.superAdmin) return "super_admin";
  const m = await getDoc<Member>("members", memberId(tenantId, actor.uid));
  if (!m || m.tenantId !== tenantId || m.uid !== actor.uid || m.status !== "active") return null;
  return m.role === "super_admin" ? null : m.role;
}
export const atLeast = (role: Role, min: Role) => ROLES.indexOf(role) >= ROLES.indexOf(min);
