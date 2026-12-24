/**
 * Website page a notification opens. The Cloud Functions store app paths, so:
 *  - an admin's «New Listing Awaiting Review» opens that listing on the review page;
 *  - the seller's rejection opens the edit form, to fix and resubmit.
 * Anything else keeps its own link. public/firebase-messaging-sw.js has the same admin rule.
 */
export function notificationHref(n: {
  type?: string;
  link?: string;
  meta?: Record<string, unknown> | null;
}): string {
  const id = n.meta?.listingId;
  if (n.type === "admin_listing_pending" && typeof id === "string" && id) {
    return `/admin/listings?id=${encodeURIComponent(id)}`;
  }
  const link = n.link ?? "";
  const rejected = n.type === "رفض" ? /^\/listings?\/([^/?#]+)$/.exec(link) : null;
  return rejected ? `/my-listings/${rejected[1]}/edit` : link;
}
