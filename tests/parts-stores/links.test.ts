// How the parts shops are joined to the rest of the site: guests, chats, reports, trusted stores, the site map.
import test from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import { join } from "node:path";
import { chatListingPath } from "../../lib/chat-listing-path";
import { isGuestAllowed } from "../../lib/guest-access";
import { getTargetOwner } from "../../lib/moderation/report-owner";
import { REPORT_TARGETS, chatSuffix, reportedPath } from "../../lib/parts-stores/core";
import { ACTIVITY_IDS, askOf, dashboardPath, openActivities } from "../../lib/trusted-stores/core";

test("a guest reads shops and parts, not what belongs to an account", () => {
  for (const p of ["/parts/stores", "/parts/store/u1", "/parts/item/i1"]) assert.ok(isGuestAllowed(p), p);
  for (const p of ["/parts/my-store", "/parts/my-store/import", "/parts/favorites", "/parts/storesx", "/parts"]) assert.ok(!isGuestAllowed(p), p);
});

test("a chat about a part leads to it, and no id has an underscore the rules refuse", () => {
  const id = "0b7cbe2c-8a3e-4a39-9f0e-6d2a7c1f0e11";
  assert.equal(chatListingPath(chatSuffix(id)), `/parts/item/${id}`);
  assert.ok(!chatSuffix(id).includes("_"));
  assert.equal(chatListingPath("el-x"), "/electronics/x");
});

test("a report names the owner from the part itself", async () => {
  const fs = { collection: (c: string) => ({ doc: (id: string) => ({ get: async () => ({ data: () => (`${c}/${id}` === "partsItems/p1" ? { ownerId: "owner" } : undefined) }) }) }) };
  const r = { targetType: REPORT_TARGETS.item, targetUserId: "victim" };
  assert.equal(await getTargetOwner(fs, { ...r, partsItemId: "p1" }), "owner");
  assert.equal(await getTargetOwner(fs, { ...r, partsItemId: "gone" }), null);
  assert.equal(await getTargetOwner(fs, r), null);
  assert.equal(await getTargetOwner(fs, { targetType: REPORT_TARGETS.store, targetUserId: "shop" }), "shop");
  assert.equal(reportedPath({ ...r, partsItemId: "p1" }, "r1"), "/parts/item/p1?report=r1");
  assert.equal(reportedPath({ targetType: REPORT_TARGETS.store, targetUserId: "shop" }), "/parts/store/shop");
  assert.equal(reportedPath({ targetType: "listing", targetUserId: "shop" }), null);
});

test("trusted stores are always asked by activity, so a closed section takes no place", () => {
  assert.deepEqual(openActivities((k) => k === "dealers" || k === "electronics"), ["cars", "electronics"]);
  assert.deepEqual(openActivities((k) => k === "parts_stores" || k === "dealers"), ["cars", "parts"]);
  assert.deepEqual(askOf(ACTIVITY_IDS).among, ACTIVITY_IDS);
  assert.equal(askOf(ACTIVITY_IDS, { activity: "parts", city: null, text: "" }).among, null);
  assert.equal(dashboardPath("parts"), "/parts/my-store");
});

const M = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = M._load;
const shop = { name: "محل الأمانة", status: "approved", visible: true, itemsCount: 3, city: "طرابلس" };
const item = { ownerId: "u1", name: "تيل فرامل", categoryId: "brakes", condition: "new", shown: true, inStock: true };
let docs: Record<string, object | undefined> = {};
const db = {
  doc: (path: string) => ({ get: async () => ({ id: path.split("/")[1], exists: !!docs[path], data: () => docs[path] }) }),
  collection: (c: string) => {
    const q = {
      doc: (id: string) => db.doc(`${c}/${id}`), where: () => q, orderBy: () => q, limit: () => q,
      get: async () => ({ docs: Object.entries(docs).filter(([k]) => k.startsWith(`${c}/`)).map(([k, d]) => ({ id: k.split("/")[1], data: () => d })) }),
    };
    return q;
  },
};
M._load = (id, ...rest) =>
  id === "@/lib/admin/api-helpers" ? { getAdminApp: () => ({}), getAdminFirestore: () => db }
    : id.startsWith("@/") ? load(join(__dirname, "..", "..", id.slice(2)), ...rest) : load(id, ...rest);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const server = require("../../lib/parts-stores/server") as typeof import("../../lib/parts-stores/server");
const put = (more: Record<string, object | undefined> = {}) =>
  (docs = { "featureFlags/parts_stores": { enabled: true }, "partsStores/u1": shop, "partsItems/p1": item, ...more });

test("the server writes a page only while the section is open and the shop is shown", async () => {
  put();
  assert.equal((await server.publicShop("u1"))?.name, "محل الأمانة");
  assert.equal((await server.publicPart("p1"))?.item.name, "تيل فرامل");
  for (const closed of [{ "featureFlags/parts_stores": undefined }, { "featureFlags/parts_stores": { enabled: false } }, { "partsStores/u1": { ...shop, visible: false } }]) {
    put(closed);
    assert.equal(await server.publicShop("u1"), null);
    assert.equal(await server.publicPart("p1"), null);
  }
  put({ "partsItems/p1": { ...item, shown: false } });
  assert.equal(await server.publicPart("p1"), null);
  assert.equal(await server.publicPart("a/b"), null);
});

test("only an open section is in the site map, without the parts of a hidden shop", async () => {
  put({ "featureFlags/parts_stores": { enabled: false } });
  assert.equal(await server.partsInSitemap(), false);
  assert.deepEqual(await server.partsPages(), []);
  put({ "partsItems/p2": { ...item, ownerId: "stopped" } });
  assert.equal(await server.partsInSitemap(), true);
  assert.deepEqual((await server.partsPages()).map((p) => p.path), ["/parts/stores", "/parts/store/u1", "/parts/item/p1"]);
});

test("a closed or hidden page is not for search engines, an open one has one address", () => {
  assert.deepEqual(server.shopMetadata(null).robots, { index: false, follow: true });
  assert.equal(server.shopMetadata({ ...shop, uid: "u1" } as never).alternates?.canonical, "https://www.bratshocar.com/parts/store/u1");
});
