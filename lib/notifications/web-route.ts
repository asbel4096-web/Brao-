/**
 * وجهة الإشعار (K1) → مسار الموقع (K2). دوال نقية بلا استيراد.
 */
export interface NotificationDestination {
  v?: number;
  type: string;
  id?: string;
  url?: string;
  market?: string;
  ownerId?: string;
  label?: string;
}

/** مفاتيح الشاشات (K2) → مسار الموقع. */
export const SITE_SCREENS: Readonly<Record<string, string>> = Object.freeze({
  home: "/",
  dealers: "/traders",
  services: "/categories",
  community: "/friday-market",
  oil_guide: "/",
  categories: "/categories",
  tow_trucks: "/tow-trucks",
});

const TYPES = [
  "listing", "account", "post", "reel", "reels", "section", "screen", "banner", "external",
];

function validId(v: unknown): v is string {
  return (
    typeof v === "string" &&
    v.length >= 1 &&
    v.length <= 128 &&
    !v.includes("/") &&
    v !== "." &&
    v !== ".."
  );
}

function validExternal(v: unknown): v is string {
  if (typeof v !== "string" || v.length > 500 || !v.startsWith("https://")) return false;
  return v.slice("https://".length).split(/[/?#]/)[0].length > 0;
}

/** مسار الموقع للوجهة، أو null (بنر / نوع مجهول / بيانات غير صالحة). */
export function webRouteOf(d: unknown): string | null {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const { type, id, url, ownerId } = d as Record<string, unknown>;
  if (typeof type !== "string" || !TYPES.includes(type)) return null;
  switch (type) {
    case "reels":
      return "/";
    case "external":
      return validExternal(url) ? url : null;
    case "banner":
      return null;
    case "reel":
      if (!validId(id)) return null;
      return validId(ownerId) ? `/traders/${encodeURIComponent(ownerId)}` : "/";
    case "screen":
      if (!validId(id)) return null;
      return Object.prototype.hasOwnProperty.call(SITE_SCREENS, id) ? SITE_SCREENS[id] : null;
    default: {
      if (!validId(id)) return null;
      const e = encodeURIComponent(id);
      if (type === "listing") return `/listings/${e}`;
      if (type === "account") return `/traders/${e}`;
      if (type === "post") return `/friday-market/post/${e}`;
      return `/listings?category=${e}`; // section
    }
  }
}

/** وجهة الإشعار إن وُجدت، وإلا `link` القديم، وإلا null. */
export function notificationHref(n: { destination?: unknown; link?: string | null }): string | null {
  return webRouteOf(n.destination) ?? (n.link || null);
}
