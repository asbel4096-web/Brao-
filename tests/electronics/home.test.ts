// The electronics block of the home page: its ten sections, and when a row needs a read of its own.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as el from "../../lib/electronics/core";
import * as h from "../../lib/electronics/home";
import * as q from "../../lib/electronics/query";
import { makerLine, sellerLine } from "../../lib/electronics/text";

const c = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).electronics;
const categories: el.Category[] = c.categories.map((x: any) => el.parseCategory(x.id, x));
const now = Date.now();
const item = (id: string, d: object = {}) => q.parseItem(id, { ...c.validListing, status: "approved", ownerId: "u1", expiresAt: now + 1e9, ...d });
const nobody = () => false;
const phones = h.homeQuery(h.HOME_SECTIONS[0]);
const tablets = h.homeQuery(h.HOME_SECTIONS[3]);

test("ten sections, all of them in the catalog, each with its own page", () => {
  assert.equal(h.HOME_SECTIONS.length, 10);
  assert.deepEqual(h.homeSections(categories), h.HOME_SECTIONS);
  assert.deepEqual(h.homeSections(null), h.HOME_SECTIONS);
  assert.equal(new Set(h.HOME_SECTIONS.map((s) => q.pathOf(h.homeQuery(s)))).size, 10);
  assert.equal(q.pathOf(tablets), "/electronics/list?category=phones&subcategory=tablets");
});
test("a category or subcategory that staff turned off is not shown", () => {
  const off = categories.map((x) => x.id === "audio" ? { ...x, active: false }
    : x.id === "phones" ? { ...x, subcategories: x.subcategories.map((s) => ({ ...s, active: s.id !== "tablets" })) } : x);
  assert.deepEqual(h.homeSections(off).map((s) => s.id), h.HOME_SECTIONS.map((s) => s.id).filter((id) => id !== "audio" && id !== "tablets"));
});
test("a row: its own kind, in the order read, on sale, not from a blocked seller", () => {
  const items = [
    item("a", { categoryId: "phones", subcategoryId: "smartphones" }), item("t", { categoryId: "phones", subcategoryId: "tablets" }),
    item("old", { categoryId: "phones", subcategoryId: "smartphones", expiresAt: now - 1 }), item("sold", { categoryId: "phones", subcategoryId: "smartphones", status: "sold" }),
    item("no", { categoryId: "phones", subcategoryId: "smartphones", ownerId: "bad" }), item("b", { categoryId: "phones", subcategoryId: "smartphones" }),
  ];
  const ids = (x: q.Item[]) => x.map((l) => l.id);
  assert.deepEqual(ids(h.homeRow(items, phones, now, (u) => u === "bad")), ["a", "b"]);
  assert.deepEqual(ids(h.homeRow(items, tablets, now, nobody)), ["t"]);
  assert.equal(h.homeRow(Array.from({ length: 20 }, (_, i) => item(`x${i}`)), h.homeQuery(), now, nobody).length, h.HOME_ROW);
});
const phonesOf = (n: number) => Array.from({ length: n }, (_, i) => item(`p${i}`, { categoryId: "phones", subcategoryId: "smartphones" }));
test("a product in the row of the newest is not repeated in the row of its section", () => {
  const first = phonesOf(13);
  assert.deepEqual(h.sectionRow(first, first, phones, now, nobody).map((l) => l.id), ["p10", "p11", "p12"]);
  assert.deepEqual(h.sectionRow(first.slice(0, 1), first.slice(0, 1), phones, now, nobody), []);
  // A blocked seller takes no place in the row of the newest.
  first[0] = item("bad", { categoryId: "phones", subcategoryId: "smartphones", ownerId: "bad" });
  assert.deepEqual(h.sectionRow(first, first, phones, now, (u) => u === "bad").map((l) => l.id), ["p11", "p12"]);
  // A section's own read is as long as the first one, so its row is full even when all of the newest are its own.
  assert.equal(h.sectionRow(phonesOf(20), phonesOf(h.HOME_FIRST), phones, now, nobody).length, h.HOME_ROW);
});
test("a row reads only when the first read does not hold it", () => {
  const few = phonesOf(h.HOME_ROW + 1), many = phonesOf(2 * h.HOME_ROW);
  assert.equal(h.rowFromFirst({ items: few, hasMore: false }, phones, now, nobody)?.length, 1);
  assert.deepEqual(h.rowFromFirst({ items: few, hasMore: false }, tablets, now, nobody), []);
  assert.equal(h.rowFromFirst({ items: few, hasMore: true }, phones, now, nobody), null);
  assert.equal(h.rowFromFirst({ items: many, hasMore: true }, phones, now, nobody)?.length, h.HOME_ROW);
});
test("company, model and seller on the card", () => {
  assert.equal(makerLine({ brandName: "Apple", brandText: null, model: "iPhone 13" }), "Apple iPhone 13");
  assert.equal(makerLine({ brandName: "أخرى", brandText: "Tecno", model: null }), "Tecno");
  assert.equal(sellerLine({ sellerType: "store", storeName: "متجر النور" }), "متجر النور");
  assert.equal(sellerLine({ sellerType: "store", storeName: null }), "متجر");
  assert.equal(sellerLine({ sellerType: "individual", storeName: null }), "بائع فرد");
});
