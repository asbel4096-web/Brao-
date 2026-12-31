// The owner's form and the reviewer's choices, before anything is sent.
import test from "node:test";
import assert from "node:assert/strict";
import {
  branchOf, decisionsOf, departmentStatus, draftOf, errorText, payloadOf, prefill, stepErrors, stepOf, withType, type Draft,
} from "../../lib/merchant/form";
import { parseMerchant, validateMerchant, type DepartmentFacts } from "../../lib/merchant/core";

const showroom = {
  accountType: "dealer", businessName: "معرض النور", city: "طرابلس", dealerBio: "سيارات مستوردة", phone: "0912345678", whatsapp: "0912345678",
  dealerLogo: "https://x/logo.jpg", dealerCover: "https://x/cover.jpg", photoURL: "https://x/me.jpg",
  workingHours: { sat: { open: "09:00", close: "18:00" }, fri: "closed", mon: "من 9", sun: { open: "9", close: "18:00" } },
};
const agent = { name: "مكتب النور", city: "بنغازي", bio: "عقارات", phone: "0923456789", logo: "https://x/a.jpg", visible: true };
const electronics = { name: "نور تك", city: "مصراتة", phone: "0911111111", cover: "https://x/c.jpg" };
const full: Draft = {
  ...prefill({}), type: "general_store", departments: ["cars", "electronics"], name: " متجر النور ", city: "طرابلس", phone: "0912345678",
};

test("the form starts from what the account has, without its pictures and numbers", () => {
  for (const d of [prefill({ profile: showroom }), prefill({ profile: showroom, agent, electronics }), prefill({ agent }), prefill({ electronics })]) {
    assert.deepEqual([d.logo, d.cover, d.phone, d.whatsapp], [null, null, "", ""]);
    assert.doesNotMatch(JSON.stringify(d), /https:|09\d{8}/);
  }
  const one = prefill({ profile: showroom });
  assert.deepEqual([one.type, one.departments, one.name, one.city, one.bio], ["car_dealership", ["cars"], "معرض النور", "طرابلس", "سيارات مستوردة"]);
  assert.deepEqual(one.hours, { sat: { open: "09:00", close: "18:00" }, fri: { closed: true } }, "hours that cannot be read are left out");
  assert.deepEqual([prefill({ agent }).type, prefill({ electronics }).type], ["real_estate_office", "electronics_store"]);
});

test("whoever has more than one gets a store with all of them", () => {
  const d = prefill({ profile: showroom, electronics });
  assert.deepEqual([d.type, d.departments, d.name], ["general_store", ["cars", "electronics"], "معرض النور"]);
  assert.deepEqual(prefill({ agent, electronics }).departments, ["real_estate", "electronics"]);
});

test("a personal account starts empty: its own name is not a store's name", () => {
  const d = prefill({ profile: { accountType: "personal", name: "سالم", businessName: "قديم", city: "طرابلس", phone: "0912345678" } });
  assert.deepEqual([d.type, d.departments, d.name, d.city, d.phone], ["", [], "", "طرابلس", ""]);
  assert.equal(prefill({ profile: { businessName: "معرض قديم" } }).type, "car_dealership", "accounts older than accountType");
});

test("each problem belongs to one step", () => {
  const empty = prefill({});
  assert.deepEqual(Object.keys(stepErrors(empty, 1)).sort(), ["departments", "type"]);
  assert.deepEqual(Object.keys(stepErrors(empty, 2)).sort(), ["city", "name"]);
  assert.deepEqual(stepErrors(empty, 3), {});
  const bad: Draft = { ...full, phone: "12", social: { website: "http://x.ly" }, branches: [{ ...branchOf("b1"), name: "ف" }] };
  assert.deepEqual(stepErrors(bad, 1), {});
  assert.deepEqual(stepErrors(bad, 2), { phone: "invalid", social: "invalid" });
  assert.deepEqual(stepErrors(bad, 3), { "branches.0.name": "too_short", "branches.0.city": "required" });
  const all = validateMerchant(payloadOf(bad, {}));
  assert.equal(Object.keys(all).length, [1, 2, 3].flatMap((s) => Object.keys(stepErrors(bad, s as 1 | 2 | 3))).length, "none is lost");
  assert.deepEqual(["type", "logo", "branches.3.phone", "hours", "something"].map(stepOf), [1, 2, 3, 3, 2]);
});

test("what is sent is the form only, trimmed, and fits the rules of the server", () => {
  const p = payloadOf({ ...full, status: "approved", visible: true, uid: "x", revision: 9 } as Draft, {});
  assert.deepEqual(Object.keys(p).sort(), [
    "bio", "branches", "city", "countryCode", "cover", "departments", "hours", "logo", "name", "paymentMethods", "phone", "social", "type", "whatsapp",
  ]);
  assert.deepEqual([p.name, p.bio, p.whatsapp, p.hours, p.countryCode], ["متجر النور", null, null, null, "LY"]);
  assert.deepEqual(validateMerchant(p), {});
});

test("a new picture is checked once it has a link, and empty links are not sent", () => {
  const d: Draft = { ...full, logo: "local:1", cover: "https://x/c.jpg", social: { facebook: " ", website: " https://x.ly " } };
  assert.equal(payloadOf(d, {}).logo, null);
  assert.equal(payloadOf(d, { "local:1": "https://x/new.jpg" }).logo, "https://x/new.jpg");
  assert.equal(payloadOf(d, {}).cover, "https://x/c.jpg");
  assert.deepEqual(payloadOf(d, {}).social, { website: "https://x.ly" });
});

test("a stored store opens as it was saved, with the name and pictures that wait for a reviewer", () => {
  const stored = { ...payloadOf({ ...full, branches: [{ ...branchOf("b1"), name: "الفرع", city: "سبها", location: { lat: 27, lng: 14 } }] }, {}), status: "approved", visible: true, revision: 4 };
  const m = parseMerchant("u", stored);
  const { status: _s, visible: _v, revision: _r, ...form } = stored;
  assert.deepEqual(payloadOf(draftOf(m, null), {}), form);
  const d = draftOf(m, { name: "الاسم الجديد", type: "electronics_store", logo: "https://x/n.jpg", cover: null });
  assert.deepEqual([d.name, d.type, d.logo, d.cover, d.city], ["الاسم الجديد", "electronics_store", "https://x/n.jpg", null, "طرابلس"]);
});

test("choosing an activity chooses its department and keeps the others", () => {
  assert.deepEqual(withType(prefill({}), "spare_parts_store").departments, ["parts"]);
  const d = withType({ ...prefill({}), departments: ["electronics"] }, "car_dealership");
  assert.deepEqual([d.type, d.departments], ["car_dealership", ["cars", "electronics"]], "in the order of the page");
  assert.deepEqual(withType(d, "general_store").departments, ["cars", "electronics"]);
});

const FACTS: DepartmentFacts = {
  signedIn: true, counts: {}, realEstateOpen: true, agentVisible: true, electronicsOpen: true, electronicsStoreVisible: true, providerVisible: false,
};
test("an owner is told what each hidden section waits for, with the page that completes it", () => {
  const at = (d: string, f: Partial<DepartmentFacts> = {}) => departmentStatus(d, { ...FACTS, ...f });
  for (const d of ["cars", "parts"]) assert.deepEqual([at(d).shown, at(d).href], [false, "/add-listing"]);
  assert.deepEqual([at("services").shown, at("services").href], [false, "/service-providers/edit"]);
  assert.equal(at("real_estate", { agentVisible: false }).href, "/real-estate/card");
  assert.equal(at("real_estate").href, "/real-estate/add", "the card is there, a property is not");
  assert.equal(at("electronics", { electronicsStoreVisible: false }).href, "/electronics/my-store");
  assert.equal(at("electronics").href, "/electronics/add");
  assert.deepEqual([at("electronics", { electronicsOpen: false }).shown, at("electronics", { electronicsOpen: false }).href], [false, ""]);
  assert.deepEqual([at("real_estate", { realEstateOpen: false }).shown, at("real_estate", { realEstateOpen: false }).href], [false, ""]);
  for (const d of ["cars", "parts", "services", "real_estate", "electronics"]) {
    const s = at(d, { counts: { [d]: 3 } });
    assert.equal(s.shown, true, d);
    assert.match(s.text, /3/);
    assert.ok(at(d).text.length > 5);
  }
  assert.equal(at("services", { providerVisible: true }).shown, true);
});

test("the reviewer sees only the decisions the server takes", () => {
  const of = (status: string, needsRecheck = false) => decisionsOf({ status, needsRecheck });
  assert.deepEqual(of("pending"), ["approve", "reject", "suspend"]);
  assert.deepEqual(of("rejected"), ["approve", "suspend"]);
  assert.deepEqual(of("approved"), ["suspend"]);
  assert.deepEqual(of("approved", true), ["approve", "reject", "suspend"]);
  assert.deepEqual(of("suspended"), ["restore"]);
});

test("problems are told in Arabic", () => {
  for (const [f, c] of [["departments", "too_short"], ["departments", "invalid"], ["departments", "required"], ["name", "too_short"], ["phone", "invalid"],
    ["social", "invalid"], ["logo", "invalid"], ["branches.0.name", "required"], ["branches", "too_many"], ["hours", "invalid"], ["x", "whatever"]]) {
    assert.match(errorText(f, c), /^[\u0600-\u06FF0-9 .:/،«»a-z]+$/, `${f} ${c}`);
  }
});
