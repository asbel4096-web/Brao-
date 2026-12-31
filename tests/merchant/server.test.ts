// What the server may put in the page of a merchant, and when it leaves the page to the showroom as before.
import test from "node:test";
import assert from "node:assert/strict";
import { readMerchant } from "../../lib/merchant/read";
import { departmentsToShow } from "../../lib/merchant/core";

const NOW = 1_800_000_000_000;
type Docs = Record<string, any>;
const shown = {
  type: "general_store", departments: ["cars", "real_estate", "electronics"], name: "متجر النور", bio: "اتصل 0912345678", city: "طرابلس", countryCode: "LY",
  phone: "0912345678", whatsapp: "0923456789", branches: [{ id: "a", name: "الفرع", city: "مصراتة", address: "قرب 0912345678", phone: "0911111111" }],
  status: "approved", visible: true, revision: 1,
};
const product = { ownerId: "u", status: "approved", title: "هاتف 0912345678", price: 900, images: ["https://x/1.jpg"], expiresAt: NOW + 1, publishedAt: 1 };
const all: Docs = {
  "featureFlags/unified_merchant": { enabled: true }, "featureFlags/real_estate": { enabled: true }, "featureFlags/electronics": { enabled: true },
  "merchants/u": shown, "publicProfiles/u": { name: "x" }, "real_estate_agents/u": { visible: true },
  "electronicsStores/u": { status: "approved", visible: true, name: "s" }, "electronics/p1": product,
};
/** The few reads the page makes, over plain objects. `broken`: a path whose read fails. */
function fake(docs: Docs, broken = "") {
  const reads: string[] = [];
  const get = async (path: string) => {
    reads.push(path);
    if (broken && path.startsWith(broken)) throw new Error("unavailable");
    return { exists: path in docs, data: () => docs[path] };
  };
  const list = (name: string, tests: [string, unknown][] = [], max = 1e9): any => ({
    doc: (id: string) => ({ get: () => get(`${name}/${id}`) }),
    where: (f: string, _op: string, v: unknown) => list(name, [...tests, [f, v]], max),
    orderBy: () => list(name, tests, max),
    limit: (n: number) => list(name, tests, n),
    get: async () => {
      await get(`${name}?`);
      const found = Object.entries(docs).filter(([k, d]) => k.startsWith(`${name}/`) && tests.every(([f, v]) => d[f] === v)).slice(0, max);
      return { docs: found.map(([k, d]) => ({ id: k.split("/")[1], data: () => d })) };
    },
  });
  return { db: { collection: (name: string) => list(name) }, reads };
}
const without = (key: string) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
const put = (key: string, more: object) => ({ ...all, [key]: { ...all[key], ...more } });

test("a shown merchant, its offices and its products", async () => {
  const s = await readMerchant(fake(all).db, "u", NOW);
  assert.equal(s?.merchant.name, "متجر النور");
  assert.equal(s?.realEstate, true);
  assert.deepEqual(s?.electronics.map((x) => x.path), ["/electronics/p1"]);
});
test("no phone number leaves the server, also not inside a text", async () => {
  assert.ok(!/09\d{8}/.test(JSON.stringify(await readMerchant(fake(all).db, "u", NOW))));
});
for (const [name, docs] of Object.entries({
  "the flag is closed": put("featureFlags/unified_merchant", { enabled: false }), "there is no flag": without("featureFlags/unified_merchant"),
  "there is no record": without("merchants/u"), "it waits": put("merchants/u", { status: "pending", visible: false }),
  "it was stopped": put("merchants/u", { status: "suspended" }), "it is hidden": put("merchants/u", { visible: false }),
  "the account has no public profile": without("publicProfiles/u"),
})) test(`the showroom page stays when ${name}`, async () => assert.equal(await readMerchant(fake(docs).db, "u", NOW), null));
for (const broken of ["merchants/", "featureFlags/", "electronicsStores/", "real_estate_agents/"]) {
  test(`the showroom page stays when ${broken} cannot be read`, async () => assert.equal(await readMerchant(fake(all, broken).db, "u", NOW), null));
}
test("a closed section or a hidden store gives nothing", async () => {
  for (const docs of [put("featureFlags/electronics", { enabled: false }), put("electronicsStores/u", { visible: false }), put("electronics/p1", { expiresAt: NOW - 1 })]) {
    assert.deepEqual((await readMerchant(fake(docs).db, "u", NOW))?.electronics, []);
  }
  for (const docs of [put("featureFlags/real_estate", { enabled: false }), put("real_estate_agents/u", { visible: false }), without("real_estate_agents/u")]) {
    assert.equal((await readMerchant(fake(docs).db, "u", NOW))?.realEstate, false);
  }
});
test("only the chosen sections are read, and properties never", async () => {
  const f = fake(put("merchants/u", { departments: ["cars"] }));
  await readMerchant(f.db, "u", NOW);
  assert.deepEqual(f.reads.sort(), ["featureFlags/unified_merchant", "merchants/u", "publicProfiles/u"]);
  const g = fake(all);
  await readMerchant(g.db, "u", NOW);
  assert.ok(!g.reads.some((r) => r.startsWith("real_estate_listings")));
});
test("a strange account id is no account", async () => {
  for (const id of ["", "a/b", ".."]) assert.equal(await readMerchant(fake(all).db, id, NOW), null);
});
test("a section that could not be read stays, in its place, to be tried again", () => {
  const facts = { signedIn: true, counts: { cars: 2, services: 0 }, realEstateOpen: true, agentVisible: false, electronicsOpen: true, electronicsStoreVisible: false, providerVisible: false };
  assert.deepEqual(departmentsToShow(["cars", "electronics", "services"], facts, ["electronics"]), ["cars", "electronics"]);
  assert.deepEqual(departmentsToShow(["electronics", "services"], facts, []), []);
});
