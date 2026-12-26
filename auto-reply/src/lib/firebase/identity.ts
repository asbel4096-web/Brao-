import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";
import { IdentityPoolClient } from "google-auth-library";
import type { Credential } from "firebase-admin/app";

export interface Federated { provider: string; clientEmail: string }

let cached: { key: string; client: IdentityPoolClient } | null = null;

/**
 * Exchanges the token Vercel gives this deployment for one-hour access as the service account.
 * No key is stored anywhere. Google accepts it only from the Vercel project and environment the owner allowed.
 */
export function federatedClient(id: Federated, token: () => Promise<string> = () => getVercelOidcToken()): IdentityPoolClient {
  const key = `${id.provider} ${id.clientEmail}`;
  if (cached?.key === key) return cached.client;
  const client = new IdentityPoolClient({
    type: "external_account",
    audience: `//iam.googleapis.com/${id.provider}`,
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    token_url: "https://sts.googleapis.com/v1/token",
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${id.clientEmail}:generateAccessToken`,
    subject_token_supplier: { getSubjectToken: token },
  });
  client.scopes = ["https://www.googleapis.com/auth/cloud-platform"];
  cached = { key, client };
  return client;
}

/** The same identity in the form firebase-admin expects. */
export function adminCredential(client: Pick<IdentityPoolClient, "getAccessToken" | "credentials">): Credential {
  return {
    async getAccessToken() {
      const { token } = await client.getAccessToken();
      if (!token) throw new Error("Google returned no access token");
      const left = Math.floor(((client.credentials.expiry_date ?? 0) - Date.now()) / 1000);
      return { access_token: token, expires_in: Math.max(left, 1) };
    },
  };
}
