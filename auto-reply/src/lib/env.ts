import "server-only";
import { createHash } from "node:crypto";

const read = (...names: string[]) => {
  for (const n of names) { const v = process.env[n]?.trim(); if (v) return v; }
  return "";
};

export class ConfigError extends Error {}
const need = (...names: string[]) => {
  const v = read(...names);
  if (!v) throw new ConfigError(`Missing environment variable ${names[0]}`);
  return v;
};

export type FirebaseIdentity =
  | { kind: "federated"; provider: string; clientEmail: string }
  | { kind: "default" }
  | { kind: "key"; clientEmail: string; privateKey: string };

export const usingEmulator = () => !!process.env.FIRESTORE_EMULATOR_HOST;

export const env = {
  baseUrl: () => need("APP_BASE_URL").replace(/\/+$/, ""),
  // The FIREBASE_ADMIN_* names are the ones the existing Vercel project already uses.
  firebaseProject: () => need("FIREBASE_PROJECT_ID", "FIREBASE_ADMIN_PROJECT_ID"),
  /**
   * How the server proves who it is to Firebase. An identity without a stored key comes first:
   * 1. federated: Vercel's own short-lived token, exchanged for the service account's access.
   * 2. default: Application Default Credentials, only when FIREBASE_USE_ADC=true.
   * 3. key: a service account key.
   */
  firebaseIdentity: (): FirebaseIdentity => {
    const provider = read("GCP_WORKLOAD_IDENTITY_PROVIDER");
    if (provider) {
      if (!/^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/.test(provider)) {
        throw new ConfigError("GCP_WORKLOAD_IDENTITY_PROVIDER must look like projects/123/locations/global/workloadIdentityPools/POOL/providers/PROVIDER");
      }
      const clientEmail = need("FIREBASE_CLIENT_EMAIL", "FIREBASE_ADMIN_CLIENT_EMAIL");
      if (!/^[a-z0-9-]+@[a-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(clientEmail)) throw new ConfigError("FIREBASE_CLIENT_EMAIL must be a service account address");
      return { kind: "federated", provider, clientEmail };
    }
    if (read("FIREBASE_USE_ADC") === "true") return { kind: "default" };
    return {
      kind: "key",
      clientEmail: need("FIREBASE_CLIENT_EMAIL", "FIREBASE_ADMIN_CLIENT_EMAIL"),
      privateKey: need("FIREBASE_PRIVATE_KEY", "FIREBASE_ADMIN_PRIVATE_KEY").replace(/\\n/g, "\n"),
    };
  },
  graphVersion: () => {
    const v = read("META_GRAPH_API_VERSION") || "v27.0";
    if (!/^v\d{2}\.\d$/.test(v)) throw new ConfigError("META_GRAPH_API_VERSION must look like v27.0");
    return v;
  },
  facebookApp: () => ({ id: need("META_APP_ID"), secret: need("META_APP_SECRET") }),
  instagramApp: () => ({ id: need("META_INSTAGRAM_APP_ID"), secret: need("META_INSTAGRAM_APP_SECRET") }),
  /**
   * Permissions for private messages, for example "pages_messaging". Meta refuses the whole sign-in when one is asked for
   * that the app does not have, so they are asked for only once they are added to the app.
   */
  messagingScopes: () => read("META_MESSAGING_SCOPES").split(",").map((s) => s.trim()).filter((s) => /^[a-z_]+$/.test(s)),
  hasFacebook: () => !!(read("META_APP_ID") && read("META_APP_SECRET")),
  hasInstagram: () => !!(read("META_INSTAGRAM_APP_ID") && read("META_INSTAGRAM_APP_SECRET")),
  webhookSecrets: () => [read("META_APP_SECRET"), read("META_INSTAGRAM_APP_SECRET")].filter(Boolean),
  /** Meta accepts at most 64 characters. A longer word is replaced by its SHA-256, which is exactly 64. */
  webhookVerifyToken: () => {
    const v = need("META_WEBHOOK_VERIFY_TOKEN");
    return v.length <= 64 ? v : createHash("sha256").update(v).digest("hex");
  },
  /** Set by Vercel itself once a "Protection Bypass for Automation" key exists. */
  protectionBypass: () => read("VERCEL_AUTOMATION_BYPASS_SECRET"),
  oauthRedirect: () => read("META_OAUTH_REDIRECT_URI") || `${env.baseUrl()}/api/meta/oauth/callback`,
  workerSecret: () => need("WORKER_SECRET"),
  /** Nothing reaches Facebook or Instagram unless this is exactly "true". */
  publishingEnabled: () => process.env.PUBLISHING_ENABLED === "true",
  /** Public values for the phone app. The MOBILE_FIREBASE_* ones exist once the two apps are registered in Firebase. */
  mobileApp: () => {
    const project = read("NEXT_PUBLIC_FIREBASE_PROJECT_ID"), sender = read("MOBILE_FIREBASE_SENDER_ID");
    const push = (os: "ANDROID" | "IOS") => { const appId = read(`MOBILE_FIREBASE_${os}_APP_ID`), apiKey = read(`MOBILE_FIREBASE_${os}_API_KEY`); return appId && apiKey && sender && project ? { appId, apiKey, senderId: sender, projectId: project } : null; };
    return { authKey: read("NEXT_PUBLIC_FIREBASE_API_KEY"), push: { android: push("ANDROID"), ios: push("IOS") } };
  },
  pushEnabled: () => !!read("MOBILE_FIREBASE_SENDER_ID"),
  superAdmins: () => read("SUPER_ADMIN_UIDS").split(",").map((s) => s.trim()).filter(Boolean),
  ai: () => ({
    provider: read("AI_PROVIDER"),
    apiKey: read("AI_API_KEY"),
    model: read("AI_MODEL"),
    baseUrl: read("AI_BASE_URL"),
    maxInput: Math.min(Number(read("AI_MAX_INPUT_TOKENS")) || 3000, 8000),
    maxOutput: Math.min(Number(read("AI_MAX_OUTPUT_TOKENS")) || 700, 2000),
    priceIn: Number(read("AI_PRICE_INPUT_USD_PER_MTOK")) || 0,
    priceOut: Number(read("AI_PRICE_OUTPUT_USD_PER_MTOK")) || 0,
  }),
  /** ENCRYPTION_KEY_REFERENCE says where the key is, never the key itself: "env:NAME". */
  encryptionKeys: () => {
    const ref = read("ENCRYPTION_KEY_REFERENCE") || "env:TOKEN_ENCRYPTION_KEY";
    const m = /^env:([A-Z0-9_]+)$/.exec(ref);
    if (!m) throw new ConfigError("ENCRYPTION_KEY_REFERENCE must look like env:TOKEN_ENCRYPTION_KEY");
    const parse = (s: string) => {
      const b = Buffer.from(s, "base64");
      if (b.length !== 32) throw new ConfigError("The encryption key must be 32 bytes in base64");
      return b;
    };
    const previous = read(`${m[1]}_PREVIOUS`);
    return [parse(need(m[1]!)), ...(previous ? [parse(previous)] : [])];
  },
};
