import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfigError, env } from "@/lib/env";
import { adminCredential, federatedClient } from "@/lib/firebase/identity";

const provider = "projects/123/locations/global/workloadIdentityPools/vercel/providers/vercel";
const email = "web@demo-auto-reply.iam.gserviceaccount.com";
afterEach(() => vi.unstubAllEnvs());

describe("which identity the server uses", () => {
  it("prefers the identity without a key, even when a key is set", () => {
    vi.stubEnv("GCP_WORKLOAD_IDENTITY_PROVIDER", provider);
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", email);
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "unused");
    expect(env.firebaseIdentity()).toEqual({ kind: "federated", provider, clientEmail: email });
  });
  it("uses default credentials only when asked", () => {
    expect(() => env.firebaseIdentity()).toThrow(ConfigError);
    vi.stubEnv("FIREBASE_USE_ADC", "true");
    expect(env.firebaseIdentity()).toEqual({ kind: "default" });
  });
  it("still accepts a key", () => {
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", email);
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "a\\nb");
    expect(env.firebaseIdentity()).toEqual({ kind: "key", clientEmail: email, privateKey: "a\nb" });
  });
  it("refuses a malformed provider or address instead of falling back to the key", () => {
    vi.stubEnv("FIREBASE_PRIVATE_KEY", "unused");
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", email);
    vi.stubEnv("GCP_WORKLOAD_IDENTITY_PROVIDER", "https://example.com");
    expect(() => env.firebaseIdentity()).toThrow(ConfigError);
    vi.stubEnv("GCP_WORKLOAD_IDENTITY_PROVIDER", provider);
    vi.stubEnv("FIREBASE_CLIENT_EMAIL", "x@evil.example/path");
    expect(() => env.firebaseIdentity()).toThrow(ConfigError);
  });
});

describe("exchanging the Vercel token", () => {
  it("sends it to Google, then acts as the service account", async () => {
    const calls: { url: string; data: string; auth: string }[] = [];
    const client = federatedClient({ provider, clientEmail: email }, async () => "vercel-token");
    client.transporter = {
      request: async (o: { url?: string; data?: unknown; headers?: Record<string, string> }) => {
        calls.push({ url: String(o.url), data: String(o.data instanceof URLSearchParams ? o.data : JSON.stringify(o.data)), auth: o.headers?.Authorization ?? "" });
        return String(o.url).includes("sts.googleapis.com")
          ? { data: { access_token: "exchanged", expires_in: 3600, token_type: "Bearer", issued_token_type: "x" }, headers: {} }
          : { data: { accessToken: "service-account-token", expireTime: new Date(Date.now() + 3600_000).toISOString() }, headers: {} };
      },
    } as unknown as typeof client.transporter;
    // The exchange itself runs in its own helper, which holds a separate transporter.
    const sts = (client as unknown as { stsCredential: { transporter: unknown } }).stsCredential;
    sts.transporter = client.transporter;

    const t = await adminCredential(client).getAccessToken();
    expect(t.access_token).toBe("service-account-token");
    expect(t.expires_in).toBeGreaterThan(3000);
    expect(calls[0]!.url).toBe("https://sts.googleapis.com/v1/token");
    expect(calls[0]!.data).toContain("subject_token=vercel-token");
    expect(calls[1]!.url).toBe(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${email}:generateAccessToken`);
    expect(calls[1]!.auth).toBe("Bearer exchanged");
  });
  it("fails when Google returns no token", async () => {
    await expect(adminCredential({ credentials: {}, getAccessToken: async () => ({ token: null }) }).getAccessToken()).rejects.toThrow("no access token");
  });
});
