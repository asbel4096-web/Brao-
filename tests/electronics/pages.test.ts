// The pure code behind the electronics pages. Links, filters and matching against contracts → electronics.search,
// the same cases as in the app (test/electronics/electronics_contract_test.dart).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as el from "../../lib/electronics/core";
import * as q from "../../lib/electronics/query";
import * as f from "../../lib/electronics/form";
import * as t from "../../lib/electronics/text";
import * as s from "../../lib/electronics/stats";
import { isGuestElectronicsPath } from "../../lib/electronics/access";
import { chatListingPath } from "../../lib/chat-listing-path";
import { qrMatrix, qrPath } from "../../lib/electronics/qr";

const c = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).electronics;
const rules = c.search;
const phones = el.parseCategory("phones", c.categories.find((x: any) => x.id === "phones"));
const apple = el.parseBrand("apple", c.brands.find((x: any) => x.id === "apple"));

test("choices, fields and orders match the contract", () => {
  assert.deepEqual([q.DAYS, q.WARRANTY_FILTERS, q.WARRANTY_MONTHS], [rules.days, rules.warranty, rules.months]);
  assert.deepEqual(Object.fromEntries(Object.entries(q.SORTS).map(([k, o]) => [k, [o.field, o.descending ? "desc" : "asc"]])), rules.sorts);
  const all = q.parseQuery(rules.linkCases.find((k: any) => k.name === "every filter").link);
  assert.deepEqual(Object.keys(q.equalsOf(all, "LY")).slice(2), Object.values(rules.equality));
  assert.ok(q.pathOf(all).startsWith(`${rules.path}?`));
});
for (const k of rules.linkCases) {
  test(`link: ${k.name}`, () => {
    const x = q.parseQuery(k.link);
    assert.deepEqual(q.toParams(x), k.params);
    assert.deepEqual(q.equalsOf(x, "LY"), { ...(x.store ? {} : { countryCode: "LY" }), status: "approved", ...k.where });
    assert.equal(q.tokenOf(x), k.word);
    const again = Object.fromEntries(new URL(q.pathOf(x), "https://x.y").searchParams);
    assert.deepEqual(q.parseQuery(again), x);
  });
}
for (const k of rules.matchCases) {
  test(`match: ${k.name}`, () => {
    const x = q.parseQuery(k.params);
    assert.deepEqual(q.toParams(x), k.params, "the case must be a valid link");
    assert.equal(q.matches(x, q.parseItem("x", { ...c.validListing, ...k.set }), Date.now()), k.expect);
  });
}
test("ranges: on the server only for the field of the order, on the device always", () => {
  const now = Date.UTC(2026, 11, 30);
  const week = now - 7 * 86_400_000;
  const by = (sort: string) => q.parseQuery({ priceMin: "5", priceMax: "9", days: "7", sort });
  assert.deepEqual(q.rangeOf(by("newest"), now), { min: week, max: null });
  assert.deepEqual(q.rangeOf(by("dearest"), now), { min: 5, max: 9 });
  const at = (publishedAt: number | null) => q.parseItem("x", { price: 7, publishedAt });
  for (const sort of ["newest", "cheapest"]) {
    assert.equal(q.matches(by(sort), at(now), now), true);
    assert.equal(q.matches(by(sort), at(week - 1), now), false);
    assert.equal(q.matches(by(sort), at(null), now), false);
  }
});
test("another category drops what belonged to the old one; clearing keeps the place and the order", () => {
  const x = q.parseQuery({ store: "u1", category: "phones", subcategory: "smart", "s.storage": "128", city: "طرابلس", sort: "cheapest" });
  assert.deepEqual(q.toParams(q.change(x, { category: "laptops" })), { store: "u1", category: "laptops", city: "طرابلس", sort: "cheapest" });
  assert.deepEqual(q.toParams(q.change(x, { category: "phones", city: null })), { store: "u1", category: "phones", subcategory: "smart", "s.storage": "128", sort: "cheapest" });
  assert.deepEqual(q.toParams(q.cleared(x)), { store: "u1", category: "phones", sort: "cheapest" });
});
test("suggestions: the start of any word, with or without «ال»", () => {
  const name = { ar: "الطاقة الشمسية", en: "Solar power" };
  for (const typed of ["طاقه", "الطا", "شمس", "sol", "POW"]) assert.equal(q.nameStarts(name, typed), true, typed);
  for (const typed of ["", " ", "اقة", "olar"]) assert.equal(q.nameStarts(name, typed), false, typed);
});

// ─── Form ───────────────────────────────────────────────────────────────────

const listing = el.parseListing("l1234567", { ...c.validListing, ownerId: "u", status: "approved" });
const secret = { contactPhone: c.validListing.contactPhone ?? "0912345678", imei: null, serial: null, invoicePaths: [] };

test("an opened edit changes nothing and is valid", () => {
  const form = f.formOf(listing, secret);
  assert.deepEqual(f.changedFields(form, phones), []);
  assert.deepEqual(f.formErrors(form, phones, apple), {});
});
test("off, empty and absent are the same change: none", () => {
  let form = f.formOf(listing, secret);
  for (const [k, v] of [["negotiable", listing.negotiable || false], ["serial", ""], ["imei", null]] as const) form = f.setField(form, k, v);
  assert.deepEqual(f.changedFields(form, phones), []);
  assert.deepEqual(f.changedFields(f.setField(form, "price", 1), phones), ["price"]);
  assert.deepEqual(f.changedFields({ ...form, photos: [...form.photos, "local:1"] }, phones), ["images"]);
});
test("another category takes away what was chosen from the old one; another brand takes the typed name", () => {
  let form = f.formOf(listing, secret);
  form = f.setField(f.setField(form, "brandId", "other"), "brandText", "نور");
  assert.equal(f.setField(form, "brandId", "apple").fields.brandText, undefined);
  form = f.setField(form, "categoryId", "laptops");
  for (const k of ["subcategoryId", "brandId", "brandText", "specs"]) assert.equal(form.fields[k], undefined, k);
});
test("fields of used items stay in the form but are not sent for a new one", () => {
  const key = phones.fields.find((x) => x.usedOnly)?.key as string;
  let form = f.setField(f.emptyForm("l1234567"), "condition", "used");
  form = f.setField(f.setField(form, `specs.${key}`, 90), "condition", "new");
  assert.deepEqual([(form.fields.specs as any)[key], f.formPayload(form, phones).specs], [90, {}]);
});
test("files: links replace local keys, invoices only with an invoice, hours only with a shown number", () => {
  let form = f.setField({ ...f.emptyForm("l1234567"), photos: ["local:a"], invoices: ["local:b"] }, "contact.from", "09:00");
  const links = { "local:a": "https://h/a.jpg", "local:b": "private-docs/u/b.jpg" };
  let sent = f.formPayload(form, phones, links);
  assert.deepEqual([sent.images, sent.invoicePaths, (sent.contact as any).from], [["https://h/a.jpg"], [], null]);
  form = f.setField(f.setField(form, "hasInvoice", true), "contact.phone", true);
  sent = f.formPayload(form, phones, links);
  assert.deepEqual([sent.invoicePaths, (sent.contact as any).from], [["private-docs/u/b.jpg"], "09:00"]);
  assert.equal(f.formErrors(form, phones, null).images, undefined);
});
test("every field has its step; a change takes back the refusals that may no longer hold", () => {
  assert.deepEqual(["model", "specs.storage", "contact.from", "imei", "?"].map(f.stepOf), [0, 1, 2, 3, 0]);
  assert.deepEqual(f.withoutRefusals({ title: "contains_phone", price: "required", "specs.a": "invalid", city: "required" }, "price"),
    { "specs.a": "invalid", city: "required" });
});
test("numbers as people type them", () => {
  assert.deepEqual(["١٬٢٠٠", "1,200", "12,5", "٣٫٥", "7.", "", "abc", "1.2.3"].map(f.parseAmount), [1200, 1200, 12.5, 3.5, 7, null, null, null]);
  assert.deepEqual(["٠٩١ 234-5678", "+218 91", "00"].map(f.parsePhone), ["0912345678", "+21891", "00"]);
});

// ─── Texts, figures, access ─────────────────────────────────────────────────

test("filters in use: a name for each, also for what this version does not know", () => {
  const x = q.parseQuery({ category: "phones", q: "ايفون", brand: "apple", priceMin: "100", priceMax: "900", warranty: "store", months: "6", "s.gone": "x", "s.batteryHealth": "80.." });
  const rows = t.filterRows(x, phones, [apple], (n) => `${n} د.ل`);
  assert.deepEqual(rows.map((r) => r.params), [["q"], ["brand"], ["priceMin", "priceMax"], ["warranty", "months"], ["s.batteryHealth"], ["s.gone"]]);
  assert.equal(rows[2].label, "100 د.ل – 900 د.ل");
  assert.equal(rows[5].label, "مواصفة أخرى");
  for (const r of rows) assert.ok(r.label && !/undefined|null/.test(r.label), r.label);
  const none = q.toParams(rows.reduce((y, r) => q.change(y, Object.fromEntries(r.params.map((p) => [p, null]))), x));
  assert.deepEqual(none, { category: "phones" });
});
test("details: the warranty as the seller gave it", () => {
  assert.equal(t.warrantyText({ type: "store", months: 6 }), "ضمان من المتجر: 6 شهر");
  assert.equal(t.warrantyText({ type: "none", months: null }), "بدون ضمان");
  const rows = t.detailRows(listing, phones, apple);
  assert.ok(rows.length > 5 && rows.every((r) => r.value));
});
test("store links: the name when there is one, always the real site", () => {
  assert.equal(t.storeLink({ uid: "u1", slug: "noor" }), "https://www.bratshocar.com/electronics/s/noor");
  assert.equal(t.storeLink({ uid: "u1", slug: null }), "https://www.bratshocar.com/electronics/store/u1");
});
test("figures: 30 days by the clock of Tripoli, hours summed, a peak only with enough events", () => {
  const now = Date.UTC(2026, 11, 30, 23, 0);
  const days = s.statsDays(now);
  assert.deepEqual([days.length, days[0], days[29]], [30, "2026-12-02", "2026-12-31"]);
  const stats = s.statsOf({ views: 9, phones: 2, chats: "x" }, { "2026-12-31": { views: 4, hours: { "09": 4, "21": 7, "99": 5 } }, "2020-01-01": { views: 100 } }, now);
  assert.deepEqual([stats.total.views, s.contactsOf(stats.total), stats.days[29].counters.views, stats.days[0].counters.views], [9, 2, 4, 0]);
  assert.deepEqual([stats.hours[9], stats.hours[21], s.peakOf(stats.hours), s.peakOf([1, 2])], [4, 7, 21, null]);
});
test("guests: only the public pages of this section", () => {
  for (const p of ["/electronics", "/electronics/", "/electronics/list", "/electronics/store/u1", "/electronics/s/noor", "/electronics/abc-12345"]) assert.equal(isGuestElectronicsPath(p), true, p);
  for (const p of ["/electronics/add", "/electronics/edit/x", "/electronics/mine", "/electronics/favorites", "/electronics/my-store/edit", "/electronics/stats", "/electronicsx", "/real-estate", "/"]) assert.equal(isGuestElectronicsPath(p), false, p);
});

// ─── QR ─────────────────────────────────────────────────────────────────────

// Made with the `qr` package of the app (level M, the same mask), so the two agree module by module.
const CODES: [text: string, size: number, sha: string][] = [
  ["x", 21, "38232e7e263ef0ca"],
  ["https://www.bratshocar.com/electronics/s/noor", 33, "a55d744764824014"],
  ["https://www.bratshocar.com/electronics/store/AbCdEfGhIjKlMnOpQrStUvWxYz12", 37, "e3eed5c800229561"],
  [`https://a.b/${"7".padStart(88, "0")}`, 41, "5fcf527e70927132"],
  [`https://a.b/${"7".padStart(128, "0")}`, 49, "1bfbc423c8da8b62"],
  [`https://a.b/${"7".padStart(163, "0")}`, 53, "dbf6f5cb3b660025"],
  [`https://a.b/${"7".padStart(188, "0")}`, 57, "7546a8cb10c391b8"],
];
test("QR: the same code as an independent generator", () => {
  for (const [text, size, sha] of CODES) {
    const m = qrMatrix(text);
    assert.equal(m.length, size, text);
    assert.equal(createHash("sha256").update(m.map((r) => r.map((d) => (d ? "1" : "0")).join("")).join("")).digest("hex").slice(0, 16), sha, text);
  }
  assert.throws(() => qrMatrix("x".repeat(214)));
  assert.ok(qrPath(qrMatrix("x")).startsWith("M4 4h1v1h-1z"));
});

test("a chat leads to the page of what it is about", () => {
  assert.equal(chatListingPath("el-abc-12345"), "/electronics/abc-12345");
  assert.equal(chatListingPath("re-abc-1"), "/real-estate/abc-1");
  assert.equal(chatListingPath("carId"), "/listings/carId");
});
