import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

const keyId = (k: Buffer) => createHash("sha256").update(k).digest("hex").slice(0, 8);

/** AES-256-GCM. `context` is authenticated, so a ciphertext copied to another tenant or account will not open. */
export function encrypt(plain: string, context: string): string {
  const key = env.encryptionKeys()[0]!;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(context));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", keyId(key), iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}
export function decrypt(sealed: string, context: string): string {
  const [v, id, iv, tag, body] = sealed.split(".");
  const key = env.encryptionKeys().find((k) => keyId(k) === id);
  if (v !== "v1" || !key || !iv || !tag || body === undefined) throw new Error("Cannot open the stored token");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"), { authTagLength: 16 });
  d.setAAD(Buffer.from(context));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}

export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const hmacHex = (secret: string, data: string | Uint8Array) => createHmac("sha256", secret).update(data).digest("hex");
export const randomId = (bytes = 16) => randomBytes(bytes).toString("base64url");

const derived = (label: string, key = env.encryptionKeys()[0]!) => Buffer.from(hkdfSync("sha256", key, "", label, 32));
/** One-way key for a commenter, different in every tenant. */
const userKey = (id: string, key: ReturnType<typeof env.encryptionKeys>[number]) => createHmac("sha256", derived("meta-user", key)).update(id).digest("base64url").slice(0, 24);
export const metaUserKey = (id: string) => userKey(id, env.encryptionKeys()[0]!);
/** With the previous key too, so that a deletion request still finds data saved before a key change. */
export const metaUserKeys = (id: string) => env.encryptionKeys().map((k) => userKey(id, k));
export const authorKey = (tenantId: string, id: string) =>
  createHmac("sha256", derived("author")).update(`${tenantId}:${id}`).digest("base64url").slice(0, 24);

export function signState(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${createHmac("sha256", derived("oauth-state")).update(body).digest("base64url")}`;
}
export function openState<T>(state: string): T | null {
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  if (!safeEqual(sig, createHmac("sha256", derived("oauth-state")).update(body).digest("base64url"))) return null;
  try { return JSON.parse(Buffer.from(body, "base64url").toString()) as T; } catch { return null; }
}
