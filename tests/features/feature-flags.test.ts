// The admin switch must accept every flag of contracts/bratsho_contracts.json (the app runs the
// same list in test/feature_flags_2026_12_27). A name missing here is the «Unknown flag» error.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Module from "node:module";
import { ALL_FEATURE_FLAGS, FLAG_METADATA } from "../../lib/features/types";

const defaults: Record<string, boolean> = JSON.parse(
  readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")
).featureFlags.defaults;
const approved = Object.keys(defaults);

// The real route runs against an in-memory store: only the Firebase helpers are replaced.
const store = new Map<string, Record<string, unknown>>();
const logs: Record<string, unknown>[] = [];
const helpers = {
  getAdminApp: () => ({}),
  getAdminFirestore: () => ({
    collection: (c: string) => ({
      doc: (id: string) => ({
        get: async () => ({
          exists: store.has(`${c}/${id}`),
          data: () => store.get(`${c}/${id}`),
        }),
        set: async (v: Record<string, unknown>, o?: { merge?: boolean }) => {
          assert.equal(o?.merge, true);
          store.set(`${c}/${id}`, { ...store.get(`${c}/${id}`), ...v });
        },
      }),
    }),
  }),
  jsonError: (error: string, status = 400) => Response.json({ ok: false, error }, { status }),
  verifyAdminRequest: async () => ({ uid: "admin", email: "admin@example.com" }),
  logAdminAction: async (p: Record<string, unknown>) => void logs.push(p),
  FieldValue: { serverTimestamp: () => "now" },
};
const M = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = M._load;
M._load = function (id: string, ...rest: unknown[]) {
  if (id === "@/lib/admin/api-helpers") return helpers;
  if (id.startsWith("@/")) return load.call(this, join(__dirname, "..", "..", id.slice(2)), ...rest);
  return load.call(this, id, ...rest);
};
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { POST } = require("../../app/api/admin/features/[flagKey]/route");

const send = (flagKey: string, enabled: boolean): Promise<Response> =>
  POST(
    new Request(`https://example.com/api/admin/features/${flagKey}`, {
      method: "POST",
      body: JSON.stringify({ enabled }),
    }),
    { params: { flagKey } }
  );

test("the website knows exactly the approved flags", () => {
  assert.deepEqual([...ALL_FEATURE_FLAGS].sort(), [...approved].sort());
});

test("defaults and labels: website = contract", () => {
  for (const key of approved) {
    const meta = (FLAG_METADATA as Record<string, (typeof FLAG_METADATA)["wallet"]>)[key];
    assert.ok(meta, `${key}: no metadata`);
    assert.equal(meta.defaultEnabled, defaults[key], key);
    assert.ok(meta.label && meta.description, `${key}: no label`);
  }
});

for (const key of approved) {
  test(`switch on and off: ${key}`, async () => {
    // Extra fields (SMS channel, call testers) must survive the switch.
    store.set(`featureFlags/${key}`, { testers: ["u1"], channel: "sms" });
    for (const enabled of [true, false]) {
      const res = await send(key, enabled);
      const body = await res.json();
      assert.equal(res.status, 200, body.error);
      assert.deepEqual(body, { ok: true, flag: key, enabled });
      const doc = store.get(`featureFlags/${key}`)!;
      assert.equal(doc.enabled, enabled);
      assert.deepEqual(doc.testers, ["u1"]);
      assert.equal(doc.channel, "sms");
      assert.equal(logs.at(-1)?.targetId, key);
    }
  });
}

test("a name outside the list is still refused and nothing is written", async () => {
  for (const key of ["no_such_flag", "WHATSAPP_LOGIN", "whatsappLogin", "__proto__"]) {
    const before = store.size;
    const res = await send(key, true);
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /^Unknown flag/);
    assert.equal(store.size, before);
  }
});
