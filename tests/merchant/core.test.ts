// Merchants on the website: the same decisions as the server and the app, from the cases of the shared contract.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as core from "../../lib/merchant/core";

const file = "contracts/bratsho_contracts.json";
const c = JSON.parse(readFileSync(join(process.cwd(), file), "utf8")).merchant;
type Case = Record<string, any>;

const made = ({ set = {}, unset = [] }: Case) => Object.fromEntries(Object.entries({ ...c.validMerchant, ...set }).filter(([k]) => !unset.includes(k)));
for (const v of c.validationCases as Case[]) test(`form: ${v.name}`, () => assert.deepEqual(core.validateMerchant(made(v)), v.errors));
for (const v of c.departmentCases as Case[]) test(`department: ${JSON.stringify(v.listing)}`, () => assert.equal(core.departmentOf(v.listing), v.expect));
for (const v of c.visibilityCases as Case[]) test(`shown: ${v.name}`, () => assert.deepEqual(core.visibleDepartments(v.chosen, v.facts), v.expect));
for (const v of c.hoursCases as Case[]) test(`hours: ${v.name}`, () => assert.deepEqual(core.openState(v.hours, v.country, new Date(v.at)), v.expect));

test("the lists and their names are those of the contract", () => {
  assert.deepEqual(core.TYPES, c.types);
  assert.deepEqual(core.DEPARTMENTS, c.departments);
  assert.deepEqual(core.PAYMENT_METHODS, c.paymentMethods);
  assert.deepEqual(core.SOCIAL, c.social);
  assert.deepEqual(core.LIMITS, c.limits);
  assert.deepEqual([...core.PARTS].sort(), c.partsCategories.flatMap((x: Case) => [x.slug, x.name]).sort());
  assert.deepEqual([...core.SERVICES].sort(), c.serviceCategories.flatMap((x: Case) => [x.slug, x.name]).sort());
});

test("the app has the same merchant section", { skip: !process.env.APP_REPO }, () => {
  const other = join(process.env.APP_REPO!, file);
  assert.ok(existsSync(other));
  assert.deepEqual(JSON.parse(readFileSync(other, "utf8")).merchant, c);
});

const stored = {
  ...c.validMerchant, status: "approved", visible: true, revision: 3, bio: "اتصل 0912345678 أو ٠٩٢٣٤٥٦٧٨٩", phone: "0912345678", whatsapp: "+218912345678",
  hours: { sat: { open: "09:00", close: "17:00" } }, paymentMethods: ["cash"], social: { facebook: "https://facebook.com/noor" },
  branches: [{ id: "a", name: "فرع", city: "سبها", address: "قرب 0945678901", phone: "0923456789", whatsapp: "0923456789", location: { lat: 27, lng: 14 }, hours: null }],
};

test("a stored merchant is read whole", () => {
  const m = core.parseMerchant("u1", stored);
  assert.equal(m.uid, "u1");
  assert.equal(m.visible, true);
  assert.deepEqual(m.departments, ["cars", "parts"]);
  assert.equal(m.branches[0].city, "سبها");
  assert.equal(m.revision, 3);
});

test("no phone survives for a guest, wherever the merchant wrote it", () => {
  const text = JSON.stringify(core.withoutPhones(core.parseMerchant("u1", stored)));
  assert.ok(!/0?9[1-5]\d{7}/.test(text) && !/٠٩٢/.test(text), text);
});

test("a link or city that carries a phone is not given to a guest", () => {
  const social = { facebook: "https://f.com/a", instagram: "https://x.com/?t=%2B218%2091%20234%205678", tiktok: "https://api.whatsapp.com/send?phone=201001234567", website: "https://wa.me/message/ABC" };
  const m = core.parseMerchant("u", { ...stored, city: "طرابلس 0912345678", social, branches: [{ id: "b", name: "فرع", city: "بنغازي 0923456789" }] });
  const g = core.withoutPhones(m);
  assert.deepEqual(g.social, { facebook: "https://f.com/a" });
  assert.ok(!/9[12]\d{7}/.test(g.city + g.branches[0].city), g.city);
  assert.deepEqual(m.social, social);
  for (const website of ["https://www.whatsapp.com/channel/1", "https://chat.whatsapp.com/x", "https://a.ly/%E0%A4%A"]) core.withoutPhones(core.parseMerchant("u", { ...stored, social: { website } }));
  assert.deepEqual(core.withoutPhones(core.parseMerchant("u", { ...stored, social: { website: "https://notwhatsapp.com/a" } })).social, { website: "https://notwhatsapp.com/a" });
});

test("a section whose switch could not be read is failed, not closed", () => {
  assert.equal(core.sectionOpen(false, false), "failed");
  assert.equal(core.sectionOpen(false, true), false);
  assert.equal(core.sectionOpen(true, false), true);
  assert.equal(core.sectionOpen(null, false), null);
});

test("broken data never throws and never shows", () => {
  for (const d of [{}, { departments: "x", branches: 5, hours: [], social: "s", paymentMethods: { a: 1 }, visible: true }, { status: "approved", visible: "true", branches: [null, 3, {}] }]) {
    const m = core.parseMerchant("u", d as any);
    assert.equal(m.visible, false);
    assert.deepEqual(m.departments, []);
    assert.deepEqual(m.branches, []);
  }
});

test("a link or picture that is not https is not used", () => {
  const m = core.parseMerchant("u", { ...stored, logo: "javascript:alert(1)", social: { website: "javascript:alert(1)", facebook: "https://f.com/a", other: "https://x.com" } });
  assert.equal(m.logo, null);
  assert.deepEqual(m.social, { facebook: "https://f.com/a" });
});

test("the words for the hours", () => {
  assert.equal(core.openText({ state: "open", until: "21:00", opensDay: null, opensAt: null }, "fri"), "مفتوح الآن، يغلق 21:00");
  assert.equal(core.openText({ state: "open", until: null, opensDay: null, opensAt: null }, "fri"), "مفتوح على مدار الساعة اليوم");
  assert.equal(core.openText({ state: "closed", until: null, opensDay: "sat", opensAt: "09:00" }, "fri"), "مغلق الآن، يفتح السبت 09:00");
  assert.equal(core.openText({ state: "closed", until: null, opensDay: "fri", opensAt: "16:00" }, "fri"), "مغلق الآن، يفتح 16:00");
  assert.equal(core.openText({ state: "closed", until: null, opensDay: null, opensAt: null }, "fri"), "مغلق الآن");
  assert.equal(core.openText({ state: "unknown", until: null, opensDay: null, opensAt: null }, "fri"), null);
});
