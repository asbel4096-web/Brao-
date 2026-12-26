import "server-only";
import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { Firestore, getFirestore } from "firebase-admin/firestore";
import { env, usingEmulator } from "@/lib/env";
import { adminCredential, federatedClient } from "@/lib/firebase/identity";

const NAME = "auto-reply";

export function adminApp(): App {
  const existing = getApps().find((a) => a.name === NAME);
  if (existing) return existing;
  if (usingEmulator()) {
    const projectId = process.env.FIREBASE_PROJECT_ID || "demo-auto-reply";
    // "demo-" projects can never reach a real Firebase project.
    if (!projectId.startsWith("demo-")) throw new Error("The emulator only runs with a demo- project id");
    return initializeApp({ projectId }, NAME);
  }
  const projectId = env.firebaseProject();
  const id = env.firebaseIdentity();
  const credential = id.kind === "federated" ? adminCredential(federatedClient(id))
    : id.kind === "default" ? applicationDefault()
    : cert({ projectId, clientEmail: id.clientEmail, privateKey: id.privateKey });
  return initializeApp({ credential, projectId }, NAME);
}

function openFirestore(): Firestore {
  const id = usingEmulator() ? null : env.firebaseIdentity();
  // getFirestore() accepts only a key or Application Default Credentials, so a federated identity goes to the client directly.
  if (id?.kind === "federated") {
    return new Firestore({ projectId: env.firebaseProject(), authClient: federatedClient(id), ignoreUndefinedProperties: true } as ConstructorParameters<typeof Firestore>[0]);
  }
  const f = getFirestore(adminApp());
  try { f.settings({ ignoreUndefinedProperties: true }); } catch { /* already configured after a dev reload */ }
  return f;
}

let cached: Firestore | null = null;
export function db(): Firestore {
  return (cached ??= openFirestore());
}
export const adminAuth = () => getAuth(adminApp());

export const COL = {
  tenants: "autoReplyTenants", accounts: "autoReplyAccounts", tokens: "autoReplyTokens", rules: "autoReplyRules",
  prompts: "autoReplyPrompts", comments: "autoReplyComments", queue: "autoReplyQueue", logs: "autoReplyLogs",
  settings: "autoReplySettings", usage: "autoReplyUsage", plans: "autoReplyPlans",
  subscriptions: "autoReplySubscriptions", members: "autoReplyMembers",
  posts: "autoReplyPosts", postSettings: "autoReplyPostSettings", aiCache: "autoReplyAiCache", rateLimits: "autoReplyRateLimits",
  devices: "autoReplyDevices",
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
