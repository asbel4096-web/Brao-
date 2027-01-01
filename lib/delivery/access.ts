/** Which pages of delivery open without signing in: the link that follows one order. */
export const isGuestDeliveryPath = (pathname: string): boolean => /^\/delivery\/track\/[^/]+$/.test(pathname);
