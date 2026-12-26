import "server-only";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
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

/** The phone app has no cookies: it sends its short-lived Firebase token in this header. A browser never adds it by itself. */
export const bearer = (req?: NextRequest) => /^Bearer ([\w.-]{20,5000})$/.exec(req?.headers.get("authorization") ?? "")?.[1] ?? null;
export const fromApp = (req: NextRequest) => req.headers.has("authorization");

/** Firebase judged the sign-in itself. Anything else, such as a busy service, says nothing about the person. */
const refused = (e: unknown) => {
  const code = String((e as { code?: unknown } | null)?.code ?? "");
  return code.startsWith("auth/") && !["auth/internal-error", "auth/network-request-failed", "auth/network-timeout", "auth/quota-exceeded", "auth/too-many-requests"].includes(code);
};

/** Null only when the person is not signed in. Throws when that could not be checked, so that nobody is signed out by a busy service. */
export async function getActor(req?: NextRequest): Promise<Actor | null> {
  // A request that carries the header is judged by the header alone, never by a cookie next to it.
  const app = !!req && fromApp(req), token = app ? bearer(req) : (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let d;
  try { d = app ? await adminAuth().verifyIdToken(token, true) : await adminAuth().verifySessionCookie(token, true); } catch (e) {
    if (refused(e)) return null;
    throw e;
  }
  if (await isBanned(d.uid)) return null;
  return { uid: d.uid, email: d.email ?? null, emailVerified: d.email_verified === true, superAdmin: env.superAdmins().includes(d.uid) };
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
