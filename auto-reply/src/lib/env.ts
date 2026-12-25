import "server-only";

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

export const usingEmulator = () => !!process.env.FIRESTORE_EMULATOR_HOST;

export const env = {
  baseUrl: () => need("APP_BASE_URL").replace(/\/+$/, ""),
  // The FIREBASE_ADMIN_* names are the ones the existing Vercel project already uses.
  firebase: () => ({
    projectId: need("FIREBASE_PROJECT_ID", "FIREBASE_ADMIN_PROJECT_ID"),
    clientEmail: need("FIREBASE_CLIENT_EMAIL", "FIREBASE_ADMIN_CLIENT_EMAIL"),
    privateKey: need("FIREBASE_PRIVATE_KEY", "FIREBASE_ADMIN_PRIVATE_KEY").replace(/\\n/g, "\n"),
  }),
  graphVersion: () => {
    const v = read("META_GRAPH_API_VERSION") || "v27.0";
    if (!/^v\d{2}\.\d$/.test(v)) throw new ConfigError("META_GRAPH_API_VERSION must look like v27.0");
    return v;
  },
  facebookApp: () => ({ id: need("META_APP_ID"), secret: need("META_APP_SECRET") }),
  instagramApp: () => ({ id: need("META_INSTAGRAM_APP_ID"), secret: need("META_INSTAGRAM_APP_SECRET") }),
  hasFacebook: () => !!(read("META_APP_ID") && read("META_APP_SECRET")),
  hasInstagram: () => !!(read("META_INSTAGRAM_APP_ID") && read("META_INSTAGRAM_APP_SECRET")),
  webhookSecrets: () => [read("META_APP_SECRET"), read("META_INSTAGRAM_APP_SECRET")].filter(Boolean),
  webhookVerifyToken: () => need("META_WEBHOOK_VERIFY_TOKEN"),
  oauthRedirect: () => read("META_OAUTH_REDIRECT_URI") || `${env.baseUrl()}/api/meta/oauth/callback`,
  workerSecret: () => need("WORKER_SECRET"),
  /** Nothing reaches Facebook or Instagram unless this is exactly "true". */
  publishingEnabled: () => process.env.PUBLISHING_ENABLED === "true",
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
