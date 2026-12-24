import { test } from "node:test";
import assert from "node:assert/strict";
import { notificationHref } from "../../lib/notification-link";

test("an admin review notification opens that listing on the review page", () => {
  assert.equal(
    notificationHref({ type: "admin_listing_pending", link: "/listing/L1", meta: { listingId: "a b" } }),
    "/admin/listings?id=a%20b"
  );
  assert.equal(notificationHref({ type: "admin_listing_pending", link: "/listing/L1" }), "/listing/L1");
});

test("the seller's rejection opens the edit form; everything else keeps its link", () => {
  assert.equal(notificationHref({ type: "رفض", link: "/listing/L1" }), "/my-listings/L1/edit");
  assert.equal(notificationHref({ type: "اعتماد", link: "/listing/L1" }), "/listing/L1");
  assert.equal(notificationHref({ type: "message", link: "/messages/c1", meta: { listingId: "L1" } }), "/messages/c1");
  assert.equal(notificationHref({ type: "system" }), "");
});
