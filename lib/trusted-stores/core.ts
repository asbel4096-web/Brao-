/** Trusted stores: cards the server derives from the verification each activity already has (contract: trustedStores). Pure code. */
import { latinDigits, normalizeText } from "../electronics/core";

export const FLAG = "trusted_stores";
export const HOME_LIMIT = 12;
export const POSITION_MAX = 999;
export const STATUSES: Record<string, string> = { pending: "قيد المراجعة", verified: "موثّقة", rejected: "مرفوضة", suspended: "موقوفة" };

/** `words`: of a count that is one, two, 3 to 10, 11 to 99, hundreds. `plural`: the name of a list of them. */
export const ACTIVITIES = {
  cars: {
    label: "معرض سيارات", plural: "معارض السيارات", sectionFlag: "dealers", page: "/traders/",
    words: { one: "سيارة واحدة", two: "سيارتان", few: "سيارات", many: "سيارة", hundred: "سيارة" },
  },
  real_estate: {
    label: "مكتب عقاري", plural: "المكاتب العقارية", sectionFlag: "real_estate", page: "/real-estate/advertiser/",
    words: { one: "عقار واحد", two: "عقاران", few: "عقارات", many: "عقاراً", hundred: "عقار" },
  },
  electronics: {
    label: "متجر إلكترونيات", plural: "متاجر الإلكترونيات", sectionFlag: "electronics", page: "/electronics/store/",
    words: { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجاً", hundred: "منتج" },
  },
  parts: {
    label: "محل قطع غيار", plural: "محلات قطع الغيار", sectionFlag: "parts_stores", page: "/parts/store/",
    words: { one: "قطعة واحدة", two: "قطعتان", few: "قطع", many: "قطعة", hundred: "قطعة" },
  },
} as const;
export type Activity = keyof typeof ACTIVITIES;
export const ACTIVITY_IDS = Object.keys(ACTIVITIES) as Activity[];

export interface TrustedStore {
  id: string;
  uid: string;
  activity: Activity;
  name: string;
  logo: string | null;
  cover: string | null;
  city: string | null;
  rating: number | null;
  count: number;
  status: string;
  hidden: boolean;
  featured: boolean;
  position: number | null;
  /** An office whose papers are accepted and that has not made its card. */
  incomplete: boolean;
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const picture = (v: unknown) => (text(v)?.startsWith("https://") ? text(v) : null);
const whole = (v: unknown) => (typeof v === "number" && v > 0 && Number.isFinite(v) ? Math.floor(v) : 0);

/** Null for what cannot be shown: an unknown activity, or only the decision kept of a store that is gone. */
export function parseStore(id: string, raw: unknown): TrustedStore | null {
  const d = (raw ?? {}) as Record<string, unknown>;
  const uid = text(d.uid);
  const name = text(d.name);
  const activity = ACTIVITY_IDS.find((a) => a === d.activity);
  if (!uid || !name || !activity || typeof d.status !== "string" || !(d.status in STATUSES)) return null;
  return {
    id, uid, name, activity, logo: picture(d.logo), cover: picture(d.cover), city: text(d.city),
    rating: whole(d.ratingCount) && typeof d.rating === "number" && d.rating > 0 ? d.rating : null,
    count: whole(d.count), status: d.status, hidden: d.hidden === true, featured: d.featured === true,
    position: whole(d.position) || null, incomplete: d.incomplete === true,
  };
}

export const storePath = (s: Pick<TrustedStore, "activity" | "uid">) => ACTIVITIES[s.activity].page + encodeURIComponent(s.uid);

/** «24 سيارة»; null for none. */
export function countLabel({ count, activity }: Pick<TrustedStore, "count" | "activity">): string | null {
  const w = ACTIVITIES[activity].words;
  if (count < 3) return [null, w.one, w.two][count];
  const rest = count % 100;
  return `${count} ${rest < 3 ? w.hundred : rest <= 10 ? w.few : w.many}`;
}

/** The activities whose own section is open. `flag`: what is stored; a showroom section nobody closed is open. */
export const openActivities = (flag: (key: string) => boolean | undefined): Activity[] =>
  ACTIVITY_IDS.filter((a) => flag(ACTIVITIES[a].sectionFlag) ?? a === "cars");

export interface Filter { activity: Activity | null; city: string | null; text: string }

/** What is asked of trustedStores, ordered by `rank`. The open activities are always named: a card of a closed or an unknown one would take a place. */
export function askOf(open: readonly Activity[], f?: Filter): { equals: Record<string, unknown>; among: Activity[] | null } {
  return {
    equals: { shown: true, ...(f?.activity && { activity: f.activity }), ...(f?.city && { city: f.city }) },
    among: f?.activity ? null : [...open],
  };
}

export const fits = (s: TrustedStore, words: string) => normalizeText(s.name).includes(normalizeText(words));

/* ------------------------------ staff and owners ------------------------------ */
export type Choice = Pick<TrustedStore, "hidden" | "featured" | "position">;

/** What changed, or null for nothing. */
export function changeOf(was: Choice, now: Choice): Partial<Choice> | null {
  const keys = (["hidden", "featured", "position"] as const).filter((k) => was[k] !== now[k]);
  return keys.length ? Object.fromEntries(keys.map((k) => [k, now[k]])) : null;
}

/** Null removes it; undefined is not a position. */
export function parsePosition(typed: string): number | null | undefined {
  const s = latinDigits(typed).trim();
  if (!s) return null;
  const n = /^[0-9]{1,3}$/.test(s) ? Number(s) : 0;
  return n >= 1 && n <= POSITION_MAX ? n : undefined;
}

export interface ShowroomFacts { application: { type: unknown; status: unknown } | null; oldRequest: boolean }

/** A showroom asks in one of two places, and what waits decides. Null: an old request (`oldRequest`: one waits), which only the app can decide. */
export function reviewLink(activity: Activity, facts?: ShowroomFacts): string | null {
  if (activity === "real_estate") return "/admin/real-estate/business";
  if (activity === "electronics") return "/admin/electronics";
  if (activity === "parts") return "/admin/parts-stores";
  const asked = facts?.application && facts.application.type !== "account" ? facts.application : null;
  if (facts?.oldRequest && asked?.status !== "pending" && asked?.status !== "under_review") return null;
  return asked ? "/admin/seller-verification" : "/admin/users";
}

const DESKS: Record<Activity, string> = { cars: "/my-listings", real_estate: "/real-estate/mine", electronics: "/electronics/my-store", parts: "/parts/my-store" };
export const dashboardPath = (a: Activity) => DESKS[a];
