import "server-only";
import { z } from "zod";
import { openState, randomId, signState } from "@/lib/security/crypto";

export const PROVIDERS = ["facebook", "facebook_instagram", "instagram"] as const;
export type Provider = (typeof PROVIDERS)[number];
export const OAUTH_COOKIE = "ar_oauth";
const TEN_MINUTES = 600000;

const stateSchema = z.object({ t: z.string(), u: z.string(), p: z.enum(PROVIDERS), n: z.string(), e: z.number() });

/** The state is signed, expires, names the user and tenant, and must match a cookie in the same browser. */
export function newState(tenantId: string, uid: string, provider: Provider) {
  const nonce = randomId(24);
  return { nonce, state: signState({ t: tenantId, u: uid, p: provider, n: nonce, e: Date.now() + TEN_MINUTES }) };
}
export function readState(state: string | null, nonce: string | undefined, uid: string): { tenantId: string; provider: Provider } | null {
  if (!state || !nonce) return null;
  const r = stateSchema.safeParse(openState(state));
  if (!r.success || r.data.e < Date.now() || r.data.n !== nonce || r.data.u !== uid) return null;
  return { tenantId: r.data.t, provider: r.data.p };
}
