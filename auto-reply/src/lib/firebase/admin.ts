import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { env, usingEmulator } from "@/lib/env";

const NAME = "auto-reply";

function app(): App {
  const existing = getApps().find((a) => a.name === NAME);
  if (existing) return existing;
  if (usingEmulator()) {
    const projectId = process.env.FIREBASE_PROJECT_ID || "demo-auto-reply";
    // "demo-" projects can never reach a real Firebase project.
    if (!projectId.startsWith("demo-")) throw new Error("The emulator only runs with a demo- project id");
    return initializeApp({ projectId }, NAME);
  }
  const c = env.firebase();
  return initializeApp({ credential: cert(c), projectId: c.projectId }, NAME);
}

let cached: Firestore | null = null;
export function db(): Firestore {
  if (!cached) {
    cached = getFirestore(app());
    try { cached.settings({ ignoreUndefinedProperties: true }); } catch { /* already configured after a dev reload */ }
  }
  return cached;
}
export const adminAuth = () => getAuth(app());

export const COL = {
  tenants: "autoReplyTenants", accounts: "autoReplyAccounts", tokens: "autoReplyTokens", rules: "autoReplyRules",
  prompts: "autoReplyPrompts", comments: "autoReplyComments", queue: "autoReplyQueue", logs: "autoReplyLogs",
  settings: "autoReplySettings", usage: "autoReplyUsage", plans: "autoReplyPlans",
  subscriptions: "autoReplySubscriptions", members: "autoReplyMembers",
  posts: "autoReplyPosts", aiCache: "autoReplyAiCache", rateLimits: "autoReplyRateLimits",
} as const;

export const col = (name: keyof typeof COL) => db().collection(COL[name]);

/** Firestore timestamps to Date, recursively. */
export function plain<T>(v: unknown): T {
  if (v && typeof v === "object") {
    if (typeof (v as { toDate?: unknown }).toDate === "function") return (v as { toDate(): Date }).toDate() as T;
    if (Array.isArray(v)) return v.map((x) => plain(x)) as T;
    if (v instanceof Date) return v as T;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) as T;
  }
  return v as T;
}
export async function getDoc<T>(name: keyof typeof COL, id: string): Promise<(T & { id: string }) | null> {
  const s = await col(name).doc(id).get();
  return s.exists ? { ...plain<T>(s.data()), id: s.id } : null;
}
