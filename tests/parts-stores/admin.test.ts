// What staff can decide about a parts shop, what a decision sends, and who may press it.
import test from "node:test";
import assert from "node:assert/strict";
import { LOG_LABELS as ELECTRONICS } from "../../lib/electronics/staff";
import { LOG_LABELS, parseLimit, reasonOf, reviewPayload, shopDecisions } from "../../lib/parts-stores/staff";
import { dashboardPath, reviewLink } from "../../lib/trusted-stores/core";

test("trusted stores lead to the screen and the desk of parts shops", () => {
  assert.equal(reviewLink("parts"), "/admin/parts-stores");
  assert.equal(dashboardPath("parts"), "/parts/my-store");
});

const review = { waiting: null }, waiting = { waiting: { name: "محل جديد", logo: null, cover: null } };
test("a shop is accepted or refused only after its papers were read", () => {
  assert.deepEqual(shopDecisions("pending", review), ["approve", "reject", "suspend"]);
  assert.deepEqual(shopDecisions("pending", null), ["suspend"]);
  assert.deepEqual(shopDecisions("rejected", review), ["approve", "suspend"]);
  assert.deepEqual(shopDecisions("approved", review), ["suspend"]);
  assert.deepEqual(shopDecisions("approved", waiting), ["approve", "reject", "suspend"]);
  // The change of a stopped shop waits until the shop is back.
  assert.deepEqual(shopDecisions("suspended", waiting), ["restore"]);
});

test("a decision names the version that was on the screen, and the report it closes", () => {
  const s = { uid: "u1", revision: 7 };
  assert.deepEqual(reviewPayload(s, "approve", null, null), { storeId: "u1", decision: "approve", revision: 7 });
  assert.deepEqual(reviewPayload(s, "suspend", { reasonCode: "fraud", note: "" }, "r9"),
    { storeId: "u1", decision: "suspend", revision: 7, reasonCode: "fraud", note: "", reportId: "r9" });
  assert.deepEqual(reasonOf(null, null), {});
});

test("the limit is a whole number of 1 to 50000, in any digits", () => {
  assert.deepEqual(["٧٠٠٠", " 1 ", "50000", "0", "50001", "1.5", "", "x"].map(parseLimit), [7000, 1, 50000, null, null, null, null, null]);
});

test("every action the server records has Arabic words", () => {
  for (const a of ["parts_store_approve", "parts_store_reject", "parts_store_suspend", "parts_store_restore", "parts_store_limit", "parts_item_remove", "parts_item_restore", "parts_trial_add", "parts_trial_remove", "parts_view_document"]) {
    assert.match(LOG_LABELS[a] ?? "", /[ء-ي]/, a);
    assert.equal(ELECTRONICS[a], undefined);
  }
});
