import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerWebhooks, webhookStates } from "@/lib/meta/app-webhooks";

const KEY = "bypass-key-for-tests", WORD = "verify-word-for-tests", SECRET = "app-secret-for-tests";
const ours = `https://staging.example.com/api/meta/webhooks?x-vercel-protection-bypass=${KEY}`;
let existing: unknown[] = [];
let posts: URLSearchParams[] = [];
let own = () => new Response("12345");

beforeEach(() => {
  existing = []; posts = []; own = () => new Response("12345");
  for (const [k, v] of Object.entries({ APP_BASE_URL: "https://staging.example.com", META_APP_ID: "123", META_APP_SECRET: SECRET, META_WEBHOOK_VERIFY_TOKEN: WORD, VERCEL_AUTOMATION_BYPASS_SECRET: KEY })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn(async (url: URL, init: RequestInit) => {
    if (new URL(url).origin === "https://staging.example.com") return own();
    expect(new URL(url).pathname).toMatch(/\/123\/subscriptions$/);
    if (init.method === "POST") {
      const p = init.body as URLSearchParams; posts.push(p);
      existing.push({ object: p.get("object"), callback_url: p.get("callback_url"), active: true, fields: [{ name: p.get("fields"), version: "v27.0" }] });
      return Response.json({ success: true });
    }
    return Response.json({ data: existing });
  }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("registering the address with Meta", () => {
  it("registers Page feed and Instagram comments, and nothing else", async () => {
    expect(await registerWebhooks()).toEqual([{ object: "page", state: "ready" }, { object: "instagram", state: "ready" }]);
    expect(posts.map((p) => [p.get("object"), p.get("fields"), p.get("callback_url"), p.get("verify_token")])).toEqual([["page", "feed", ours, WORD], ["instagram", "comments", ours, WORD]]);
  });
  it("leaves an object that points to another address alone", async () => {
    existing = [{ object: "page", callback_url: "https://other.example.com/hook", active: true, fields: ["feed"] }];
    expect(await registerWebhooks()).toEqual([{ object: "page", state: "other_address" }, { object: "instagram", state: "ready" }]);
    expect(posts.map((p) => p.get("object"))).toEqual(["instagram"]);
  });
  it("ignores WhatsApp and never returns an address or a secret", async () => {
    existing = [{ object: "whatsapp_business_account", callback_url: "https://wa.example.com", active: true, fields: ["messages"] }, { object: "page", callback_url: ours, active: true, fields: ["feed"] }];
    const text = JSON.stringify(await webhookStates());
    expect(text).toBe('[{"object":"page","state":"ready"},{"object":"instagram","state":"missing"}]');
    for (const s of [KEY, WORD, SECRET, "https://"]) expect(text).not.toContain(s);
  });
  it("shortens a verify word that is longer than Meta accepts", async () => {
    vi.stubEnv("META_WEBHOOK_VERIFY_TOKEN", "x".repeat(65));
    await registerWebhooks();
    expect(posts[0]!.get("verify_token")).toMatch(/^[0-9a-f]{64}$/);
    const { GET } = await import("@/app/api/meta/webhooks/route");
    const ask = (word: string) => GET(new NextRequest(`https://staging.example.com/api/meta/webhooks?hub.mode=subscribe&hub.challenge=7&hub.verify_token=${word}`));
    expect((await ask(posts[0]!.get("verify_token")!)).status).toBe(200);
    expect((await ask("wrong")).status).toBe(403);
  });
  it("asks Meta nothing when our own address is closed", async () => {
    own = () => new Response(null, { status: 302 });
    await expect(registerWebhooks()).rejects.toThrow("cannot reach");
    expect(posts).toEqual([]);
  });
  it("reports a missing field or an inactive subscription as not registered", async () => {
    existing = [{ object: "page", callback_url: ours, active: true, fields: ["mention"] }, { object: "instagram", callback_url: ours, active: false, fields: ["comments"] }];
    expect((await webhookStates()).map((s) => s.state)).toEqual(["missing", "missing"]);
  });
});
