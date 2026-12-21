// F10 — website verification constants match contracts "sellerVerification"; staff moves; badges;
// the admin page permission is held by exactly the roles the server lets review.
import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as path from "path";
import { BADGES, LIMITS, REGISTRY_REQUIRED_FOR, REVIEWER_ROLES, STATUS_LABELS, SUSPEND_ROLES, VERIFICATION_STATUSES, VERIFICATION_TYPES, badgeFor, canSubmit, needsReason, staffActionsFor } from "../../lib/seller-verification/core";
import { canPerform } from "../../lib/admin/permissions";

const all = JSON.parse(fs.readFileSync(path.join(process.cwd(), "contracts/bratsho_contracts.json"), "utf8"));
const k = all.sellerVerification;

test("constants match the contract", () => {
  assert.deepEqual([...VERIFICATION_STATUSES], k.statuses);
  assert.deepEqual([...VERIFICATION_TYPES], k.types);
  assert.deepEqual(BADGES, k.badges);
  assert.deepEqual(LIMITS, k.limits);
  assert.deepEqual(REGISTRY_REQUIRED_FOR, k.registryRequiredFor);
  assert.deepEqual(REVIEWER_ROLES, k.roles.reviewer);
  assert.deepEqual(SUSPEND_ROLES, k.roles.admin);
  assert.deepEqual(Object.keys(STATUS_LABELS), k.statuses);
});

test("staff moves follow the contract", () => {
  for (const t of k.transitions) {
    if (t.by === "owner") continue;
    for (const from of t.from) {
      assert.ok(staffActionsFor(from, t.by === "admin" ? "admin" : "moderator").includes(t.action), `${t.action} from ${from}`);
      assert.equal(needsReason(t.action), t.reasonRequired === true);
    }
  }
  assert.deepEqual(staffActionsFor("verified", "moderator"), []);
  assert.deepEqual(staffActionsFor("verified", "admin", true), []);
  assert.deepEqual(staffActionsFor("pending", "support"), []);
  assert.equal(canSubmit("rejected"), true);
  assert.equal(canSubmit("suspended"), false);
});

test("badges", () => {
  assert.equal(badgeFor({ isOfficial: true, verified: true }), "الحساب الرسمي");
  assert.equal(badgeFor({ verified: true, accountType: "dealer" }), "معرض موثّق");
  assert.equal(badgeFor({ verified: true, verificationType: "showroom" }), "معرض موثّق");
  assert.equal(badgeFor({ verified: true }), "بائع موثّق");
  assert.equal(badgeFor({ verified: false, accountType: "dealer" }), null);
});

test("verification.review is held by exactly the server's reviewer roles", () => {
  for (const role of ["super_admin", "admin", "moderator", "support", "analytics"]) {
    assert.equal(canPerform(role as any, "verification.review"), k.roles.reviewer.includes(role), role);
  }
});
