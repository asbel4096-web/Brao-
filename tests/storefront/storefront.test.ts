// F06 — showroom mini-store on the website: handles, store path, stock filter, sorting, contract.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  normalizeHandle, storePath, inStock, sortInventory, parseSort, HANDLE_RE, RESERVED_NAMES, STORE_EVENTS, STORE_SORTS,
} from "../../lib/storefront/core";

const root = join(__dirname, "..", "..", "..");

test("handles: @ stripped, lower-cased, URL-decoded; invalid and reserved names refused", () => {
  assert.equal(normalizeHandle("@Noor.Motors"), "noor.motors");
  assert.equal(normalizeHandle("%40noor"), "noor");
  for (const bad of ["ab", "a..b", ".x1", "x1.", "أحمد", "bratsho", "admin", "", null, 5]) {
    assert.equal(normalizeHandle(bad as any), null, String(bad));
  }
});

test("store path: /@handle when the account has one, else /traders/uid", () => {
  assert.equal(storePath("u1", "noor"), "/@noor");
  assert.equal(storePath("u1", null), "/traders/u1");
  assert.equal(storePath("u1", "bad name"), "/traders/u1");
});

test("in stock: approved only; sold, moderated and Friday-market posts hidden", () => {
  assert.equal(inStock({ status: "approved" }), true);
  for (const s of ["pending", "rejected", "expired", "draft", "paused"]) assert.equal(inStock({ status: s }), false, s);
  assert.equal(inStock({ status: "approved", sold: true }), false);
  assert.equal(inStock({ status: "approved", moderation: { state: "hidden" } }), false);
  assert.equal(inStock({ status: "approved", marketType: "fridayMarket" }), false);
});

test("sorting: newest, price both ways, cars without a price last", () => {
  const items = [
    { id: "a", price: 30000, createdAt: { seconds: 3 } },
    { id: "b", price: "10,000", createdAt: { seconds: 1 } },
    { id: "c", price: 0, createdAt: { seconds: 5 } },
    { id: "d", price: 50000, createdAt: { seconds: 2 } },
  ];
  const ids = (s: any) => sortInventory(items, s).map((x) => x.id);
  assert.deepEqual(ids("newest"), ["c", "a", "d", "b"]);
  assert.deepEqual(ids("price_asc"), ["b", "a", "d", "c"]);
  assert.deepEqual(ids("price_desc"), ["d", "a", "b", "c"]);
  assert.equal(items[0].id, "a", "input untouched");
  assert.equal(parseSort("nope"), "newest");
});

test("constants match the shared contract", () => {
  const k = JSON.parse(readFileSync(join(root, "contracts", "bratsho_contracts.json"), "utf8")).storefront;
  assert.equal(k.handlePattern, HANDLE_RE.source);
  assert.deepEqual(k.reservedNames, RESERVED_NAMES);
  assert.deepEqual(k.events, [...STORE_EVENTS]);
  assert.deepEqual(k.sorts, [...STORE_SORTS]);
  assert.equal(k.publicPathPrefix, "/@");
});

test("the @ rewrite and the store pages exist", () => {
  const cfg = readFileSync(join(root, "next.config.mjs"), "utf8");
  assert.match(cfg, /source: "\/@:handle", destination: "\/store\/:handle"/);
  const tabs = readFileSync(join(root, "components", "trader", "trader-tabs.tsx"), "utf8");
  assert.match(tabs, /sortInventory\(filterItems\(listings/);
  const hook = readFileSync(join(root, "hooks", "useTraderProfile.ts"), "utf8");
  assert.equal((hook.match(/\.filter\(\(l\) => inStock\(/g) || []).length, 2);
});
