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
test("a row reads only when the first read does not hold it", () => {
  const few = [item("a", { categoryId: "phones", subcategoryId: "smartphones" })];
  const many = Array.from({ length: h.HOME_ROW }, (_, i) => item(`p${i}`, { categoryId: "phones", subcategoryId: "smartphones" }));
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
