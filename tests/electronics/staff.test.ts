// The pure code of the staff pages. The decisions offered must be those the server takes (functions/src/electronics/server.ts).
import test from "node:test";
import assert from "node:assert/strict";
import * as el from "../../lib/electronics/core";
import * as s from "../../lib/electronics/staff";

test("decisions about a listing are those the server takes", () => {
  const of = (status: string, removedBy: string | null = null) => s.listingDecisions({ status, removedBy } as never);
  assert.deepEqual(of("pending"), ["approve", "requestChanges", "reject", "remove"]);
  for (const status of ["changesRequested", "rejected"]) assert.deepEqual(of(status), ["approve", "remove"]);
  for (const status of ["approved", "paused", "expired", "sold"]) assert.deepEqual(of(status), ["remove"]);
  assert.deepEqual(of("removed", "staff"), ["restore"]);
  for (const by of ["owner", "account", null]) assert.deepEqual(of("removed", by), []);
});

test("decisions about a store: a new name or badge papers add theirs", () => {
  const of = (status: string, needsRecheck: boolean, badge: string | null) => s.storeDecisions({ status, needsRecheck } as never, badge);
  assert.deepEqual(of("pending", false, null), ["approve", "reject", "suspend"]);
  assert.deepEqual(of("rejected", false, null), ["approve", "suspend"]);
  assert.deepEqual(of("approved", false, "pending"), ["verify", "refuse", "suspend"]);
  assert.deepEqual(of("approved", true, "pending"), ["approve", "reject", "refuse", "suspend"]);
  assert.deepEqual(of("approved", false, "verified"), ["unverify", "suspend"]);
  assert.deepEqual(of("suspended", false, null), ["restore"]);
});

test("a decision that hurts needs a reason, and other needs words", () => {
  assert.equal(s.reviewProblem("approve", "", ""), null);
  assert.ok(s.reviewProblem("requestChanges", "", "  "));
  assert.equal(s.reviewProblem("requestChanges", "", "غيّر الصورة"), null);
  for (const d of ["reject", "remove", "suspend", "refuse", "unverify"]) {
    assert.ok(s.needsWords(d) && s.reviewProblem(d, "", "نص"), d);
    assert.ok(s.reviewProblem(d, "other", " ل "), d);
    assert.equal(s.reviewProblem(d, "spam", ""), null, d);
  }
});

test("a report leads to the page where it is decided", () => {
  assert.equal(s.reportedPath({ targetType: "electronics", electronicsId: "a b", targetUserId: "u" }, "r/1"), "/electronics/a%20b?report=r%2F1");
  assert.equal(s.reportedPath({ targetType: "electronics_store", targetUserId: "u1" }), "/electronics/store/u1");
  for (const r of [{ targetType: "electronics", targetUserId: "u" }, { targetType: "listing", electronicsId: "x" }, { targetType: "electronics", electronicsId: 5 }, {}]) {
    assert.equal(s.reportedPath(r, "r"), null);
  }
  assert.ok(s.isElectronicsReport("electronics") && s.isElectronicsReport("electronics_store"));
  assert.ok(!s.isElectronicsReport("real_estate") && !s.isElectronicsReport(undefined));
});

test("ids come from the English name and never repeat", () => {
  assert.equal(s.idFrom("Smart Watches!", []), "smart-watches");
  assert.equal(s.idFrom("Smart Watches", ["smart-watches", "smart-watches-2"]), "smart-watches-3");
  assert.equal(s.keyFrom("Storage GB", []), "storageGb");
  assert.equal(s.keyFrom("storage gb", ["storageGb"]), "storageGb2");
  for (const name of ["", "هاتف", "5", "5G", "a", "x".repeat(90)]) {
    assert.match(s.idFrom(name, []), /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/, name);
    assert.match(s.keyFrom(name, []), /^[a-z][A-Za-z0-9]{1,29}$/, name);
  }
});

const saved = { id: "ram", nameAr: "رام", nameEn: "RAM", active: true };
const category = (): s.EditCategory => ({
  id: "phones", nameAr: "هواتف", nameEn: "Phones", icon: "smartphone", order: 1, active: true, version: 3,
  subcategories: [{ ...saved, row: 1 }, { ...saved, id: "", fresh: true, row: 2 }],
  checklist: [{ id: "", textAr: "افحص", textEn: "Check it", fresh: true }],
  fields: [{
    key: "", type: "select", labelAr: "لون", labelEn: "Body color", required: false, usedOnly: false, min: null, max: null, unit: null,
    filterable: true, onCard: false, priceKey: false, active: true, fresh: true, row: 4,
    options: [{ id: "", ar: "أسود", en: "Black", active: true, fresh: true, row: 5 }, { id: "", ar: "أسود", en: "Black", active: true, fresh: true }],
  }],
} as never);

test("what is added gets ids of its own; what is saved keeps its id", () => {
  const c = s.withIds(category());
  assert.deepEqual(c.subcategories.map((x) => x.id), ["ram", "ram-2"]);
  assert.deepEqual([c.checklist[0].id, c.fields[0].key], ["check-it", "bodyColor"]);
  assert.deepEqual(c.fields[0].options.map((o) => o.id), ["black", "black-2"]);
  // Sent twice, the ids stay the same.
  assert.deepEqual(s.withIds(c), c);
});

test("the server gets only what belongs to a category", () => {
  const sent = s.categoryPayload(s.withIds(category()));
  assert.doesNotMatch(JSON.stringify(sent), /"(fresh|row|version)"/);
  assert.deepEqual((sent.fields as { options: unknown[] }[])[0].options[0], { id: "black", ar: "أسود", en: "Black", active: true });
});

test("only places still running are listed", () => {
  const l = el.parseListing("x", { status: "approved", vipUntil: 50, featuredUntil: 500 });
  assert.deepEqual(s.runningPromos(l, 100), [{ kind: "featuredUntil", until: 500 }]);
  assert.deepEqual([1, 2, 3, 10, 15].map(s.daysText), ["يوم واحد", "يومان", "3 أيام", "10 أيام", "15 يوماً"]);
});

test("an entry of the record opens what it is about", () => {
  assert.equal(s.logPath({ targetType: "electronics", targetId: "p1" }), "/electronics/p1");
  assert.equal(s.logPath({ targetType: "electronics_store", targetId: "u1" }), "/electronics/store/u1");
  assert.equal(s.logPath({ targetType: "electronics_category", targetId: "phones" }), null);
});
