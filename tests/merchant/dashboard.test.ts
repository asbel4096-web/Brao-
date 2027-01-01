// The seller's dashboard before it is drawn: reading the answer, the list, the words and the links.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as d from "../../lib/merchant/dashboard";

const c = JSON.parse(readFileSync(join(process.cwd(), "contracts", "bratsho_contracts.json"), "utf8")).merchantDashboard;
const NOW = Date.UTC(2027, 0, 1), DAY = 86_400_000;
const row = (over: Partial<d.Row> = {}): d.Row => ({
  source: "listings", id: "a", department: "cars", title: "تويوتا كامري", image: "", price: 1, state: "active", reason: null, views: 0, contacts: 0,
  createdAt: NOW, expiresAt: null, actions: ["edit"], vin: "", partNumber: "", ...over,
});
const ids = (rows: d.Row[], f: Partial<d.Filter>) => d.filterRows(rows, { text: "", department: null, group: "all", ...f }, NOW).map((r) => r.id);

test("labels cover every id of the contract", () => {
  for (const [list, label] of [[c.states, d.stateLabel], [c.actions, d.actionLabel], [c.attention, d.attentionLabel]] as const)
    for (const x of list) assert.equal(label(x.id), x.label);
  assert.equal(d.CAP, c.cap);
});

test("search by title, VIN and part number, whatever the case and the spaces", () => {
  const rows = [row({ id: "t" }), row({ id: "v", title: "x", vin: "JTDBR32E720012345" }), row({ id: "p", title: "فلتر", partNumber: "04E 115 561-H" })];
  assert.deepEqual(ids(rows, { text: "  كامري " }), ["t"]);
  assert.deepEqual(ids(rows, { text: "تويوتاكامري" }), ["t"]);
  assert.deepEqual(ids(rows, { text: "jtdbr32e72" }), ["v"]);
  assert.deepEqual(ids(rows, { text: "04e115561h" }), ["p"]);
  assert.deepEqual(ids(rows, { text: "   " }), ["t", "v", "p"]);
  assert.deepEqual(ids(rows, { text: "لا شيء" }), []);
});

test("each group and department", () => {
  const rows = d.STATES.map((state) => row({ id: state, state })).concat(
    row({ id: "soon", expiresAt: NOW + 2 * DAY }), row({ id: "later", expiresAt: NOW + 30 * DAY }), row({ id: "e", department: "electronics", source: "electronics" }));
  assert.deepEqual(ids(rows, { group: "active" }), ["active", "soon", "later", "e"]);
  assert.deepEqual(ids(rows, { group: "review" }), ["review"]);
  assert.deepEqual(ids(rows, { group: "fix" }), ["fix"]);
  assert.deepEqual(ids(rows, { group: "off" }), ["paused", "quota", "expired"]);
  assert.deepEqual(ids(rows, { group: "expiring" }), ["expired", "soon"]);
  assert.deepEqual(ids(rows, { department: "electronics" }), ["e"]);
  assert.equal(ids(rows, {}).length, rows.length);
  assert.deepEqual(["off", "x", "", null].map(d.groupOf), ["off", "all", "all", "all"]);
});

test("an answer with missing or strange parts is read", () => {
  for (const raw of [{}, null, "x", [], { rows: "x", counts: 3, attention: [null], sections: [{}], store: 4 }]) {
    const v = d.parseDashboard(raw);
    assert.deepEqual([v.merchant, v.rows, v.store, v.followers], [null, [], null, null]);
    assert.equal(v.counts.active, 0);
  }
  const v = d.parseDashboard({
    now: NOW, merchant: { name: "نور", status: "approved" }, counts: { active: 2 }, followers: 0, truncated: ["listings", "x"], failed: ["offers"],
    attention: [{ key: "chats", count: 2 }, { key: "later_idea", count: 1 }, { key: "subscription", count: 1, target: "real_estate" }],
    rows: [{ source: "listings", id: "a", state: "teleported", actions: ["edit", "fly"] }, { source: "boats", id: "b" }, { source: "electronics", id: "", state: "active" }],
    store: { visits: 3, contacts: 1, daily: [{ day: "2027-01-01", visits: 3 }] }, sections: [{ department: "cars", views: 5, contacts: 1, days: null, since: "2027-01-02", top: [{ source: "listings", id: "a", title: "x", views: 5 }] }],
  });
  assert.deepEqual(v.rows.map((r) => [r.id, r.state, r.actions]), [["a", "hidden", ["edit"]]]);
  assert.deepEqual(v.attention.map((a) => a.key), ["chats", "subscription"]);
  assert.deepEqual([v.truncated, v.failed, v.followers, v.store?.daily.length, v.sections[0].top.length], [["listings"], ["offers"], 0, 1, 1]);
});

test("the period of the figures is said in words", () => {
  const s = (over: Partial<d.SectionFigures>): d.SectionFigures => ({ department: "x", views: 0, contacts: 0, days: 30, since: null, top: [], ...over });
  assert.equal(d.sinceText(s({})), "آخر 30 يوماً");
  assert.equal(d.sinceText(s({ since: "2027-01-02" })), "يبدأ العد من 2 يناير 2027");
  assert.equal(d.sinceText(s({ days: null, since: "2027-01-02" })), "منذ نشر الإعلانات. يُحسب بانتظام منذ 2 يناير 2027");
});

test("links of each source and of what waits", () => {
  const all = (["listings", "electronics", "real_estate"] as const).map((source) => row({ source, id: "a b" }));
  assert.deepEqual(all.map(d.rowHref), ["/listings/a%20b", "/electronics/a%20b", "/real-estate/a%20b"]);
  assert.deepEqual(all.map(d.editHref), ["/my-listings/a%20b/edit", "/electronics/edit/a%20b", "/real-estate/edit/a%20b"]);
  assert.deepEqual(all.map(d.moreHref), ["/my-listings", "/electronics/a%20b", "/real-estate/a%20b"]);
  assert.equal(d.moreHref(row({ state: "blocked" })), "/moderation/listing/a");
  assert.deepEqual(c.attention.map((a: { id: string }) => d.attentionHref(a.id)), [
    "", "", "", "/dealer/appointments", "/electronics/deals", "/messages", "/my-store/listings?group=fix", "/my-store/listings?group=quota", "/my-store/listings?group=expiring", "/electronics/my-store",
  ]);
  assert.equal(d.attentionHref("subscription", "real_estate"), "/real-estate/package");
});
