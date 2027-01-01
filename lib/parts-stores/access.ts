/** Which pages of the parts shops open without signing in: a shop, a part, and the list of shops. */
export const isGuestPartsPath = (pathname: string): boolean =>
  pathname === "/parts/stores" || pathname.startsWith("/parts/store/") || pathname.startsWith("/parts/item/");
