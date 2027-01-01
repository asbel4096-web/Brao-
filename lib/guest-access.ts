import { isGuestDeliveryPath } from "./delivery/access";
import { isGuestElectronicsPath } from "./electronics/access";
import { isGuestPartsPath } from "./parts-stores/access";

/**
 * What a visitor may open without signing in. Used by GuestGate; next.config.mjs keeps everything
 * else out of search engines (tests/seo checks that the two lists agree). Pure code.
 *
 * Opening a page here never opens data: Firestore rules still decide what can be read, and
 * lib/public-listing.ts decides which fields of a listing a guest is shown.
 */

const EXACT = new Set([
  "/", "/login", "/verify-phone", "/terms", "/privacy", "/delete-account", "/contact", "/download",
  // Read-only marketplace pages (approved content only).
  "/listings", "/categories", "/traders", "/service-providers", "/trusted-stores",
]);

const PREFIXES = [
  "/login/", "/verify-phone/", "/terms/", "/privacy/", "/reels/watch/",
  "/listings/", "/traders/", "/@", "/store/",
];

/** Whole sections: the path itself and everything under it. */
const SECTIONS = ["/cars", "/spare-parts", "/car-services", "/guides"];

export function isGuestAllowed(pathname: string): boolean {
  if (pathname === "/service-providers/edit") return false;
  if (EXACT.has(pathname) || PREFIXES.some((p) => pathname.startsWith(p))) return true;
  if (pathname.startsWith("/service-providers/")) return true;
  if (isGuestElectronicsPath(pathname) || isGuestPartsPath(pathname) || isGuestDeliveryPath(pathname)) return true;
  return SECTIONS.some((s) => pathname === s || pathname.startsWith(`${s}/`));
}
