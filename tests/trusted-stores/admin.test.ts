// Where staff decide about each activity, what a change sends, and where an owner runs each activity.
import test from "node:test";
import assert from "node:assert/strict";
import { changeOf, dashboardPath, parsePosition, reviewLink } from "../../lib/trusted-stores/core";

test("each activity is decided on its own screen", () => {
  assert.equal(reviewLink("real_estate"), "/admin/real-estate/business");
  assert.equal(reviewLink("electronics"), "/admin/electronics");
  assert.equal(reviewLink("cars", { application: "showroom", oldRequest: true }), "/admin/seller-verification");
  assert.equal(reviewLink("cars", { application: "account", oldRequest: false }), "/admin/users");
  assert.equal(reviewLink("cars", { application: null, oldRequest: false }), "/admin/users");
  assert.equal(reviewLink("cars", { application: null, oldRequest: true }), null); // only the app has that screen
});

test("only what changed is sent", () => {
  const was = { hidden: false, featured: true, position: 4 };
  assert.deepEqual(changeOf(was, { ...was, hidden: true }), { hidden: true });
  assert.deepEqual(changeOf(was, { ...was, position: null }), { position: null });
  assert.deepEqual(changeOf(was, { ...was, featured: false, position: 1 }), { featured: false, position: 1 });
  assert.equal(changeOf(was, was), null);
});

test("a position is 1 to 999, in any digits, or none", () => {
  assert.deepEqual(["٧", " 12 ", "", "0", "1000", "1.5", "x"].map(parsePosition), [7, 12, null, undefined, undefined, undefined, undefined]);
});

test("each activity has its own desk", () => {
  assert.deepEqual((["cars", "real_estate", "electronics"] as const).map(dashboardPath), ["/my-listings", "/real-estate/mine", "/electronics/my-store"]);
});
