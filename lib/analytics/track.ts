/** أحداث الموقع، مطابقة لـ lib/core/analytics/analytics_events.dart في التطبيق. */
import { findCategoryByName, findCategoryBySlug } from "../categories";

export type EventParams = Record<string, string | number>;
type Sink = (name: string, params: EventParams) => void;

let sink: Sink | null = null;

/** يضبطه مزوّد التحليلات؛ null = مطفأة. */
export function setAnalyticsSink(next: Sink | null) {
  sink = next;
}

const observers = new Set<(name: string) => void>();

/** يسمع أسماء الأحداث فقط، بلا معاملاتها. */
export function onTrack(observer: (name: string) => void) {
  observers.add(observer);
  return () => void observers.delete(observer);
}

/** لا يرمي أبداً: التحليلات لا تعطّل ما يفعله المستخدم. */
export function track(name: string, params: EventParams = {}) {
  try {
    sink?.(name, params);
  } catch {
    /* تجاهل */
  }
  observers.forEach((observer) => {
    try {
      observer(name);
    } catch {
      /* تجاهل */
    }
  });
}

const sessionListeners = new Set<() => void>();

/** ما يُحسب مرة في الجلسة يبدأ من جديد مع كل جلسة. */
export const onAnalyticsSession = (reset: () => void) => void sessionListeners.add(reset);
export const newAnalyticsSession = () => sessionListeners.forEach((reset) => reset());

const categorySlug = (category: string) =>
  (findCategoryBySlug(category) ?? findCategoryByName(category))?.slug ?? category;

const SERVICE_EVENTS: Record<string, string> = {
  mechanic: "mechanic_view",
  electrician: "electrician_view",
  tire: "tire_service_view",
  towing: "towing_service_view",
  spare_parts: "spare_parts_view",
};

const SERVICE_KINDS: Record<string, string> = {
  "mobile-mechanic": "mechanic", workshops: "mechanic", mechanic: "mechanic",
  "auto-electric": "electrician", auto_electric: "electrician",
  // في دليل الخدمات «tires» تخصص خدمة.
  "tire-services": "tire", tires: "tire",
  "tow-truck": "towing", towing: "towing",
  "car-parts": "spare_parts", "truck-parts": "spare_parts", "electric-parts": "spare_parts",
  "used-parts": "spare_parts", parts: "spare_parts",
};

/** تخصص الخدمة لقسم إعلان أو لدليل الخدمات. */
export function serviceKind(category: string | null | undefined): string | undefined {
  return category ? SERVICE_KINDS[categorySlug(category)] : undefined;
}

/** listingId عندما تأتي الخدمة من إعلان، كي يستثني الخادم صاحبه. */
export function trackServiceView(category: string | null | undefined, id: string, listingId?: string) {
  const kind = serviceKind(category);
  if (kind) track(SERVICE_EVENTS[kind], { serviceId: id, category: kind, ...(listingId ? { listingId } : {}) });
}

export function trackServiceContact(category: string | null | undefined, listingId?: string) {
  const kind = serviceKind(category);
  if (kind) track("service_contact_click", { category: kind, ...(listingId ? { listingId } : {}) });
}

export function trackListingOpen(id: string, category: string | null | undefined) {
  track("listing_details_open", { listingId: id });
  track("listing_view", { listingId: id });
  trackServiceView(category, id, id);
}

export function trackContact(name: string, listingId: string, category: string | null | undefined) {
  track(name, { listingId });
  trackServiceContact(category, listingId);
}

const FRESH_MS = 2 * 60_000;

/** أحداث تغيّر الحساب. استعادة جلسة قديمة عند فتح الصفحة ليست دخولاً. */
export function authEvents(
  before: string | null,
  after: string | null,
  { created, lastSignIn, now }: { created?: number; lastSignIn?: number; now: number },
): string[] {
  if (before && !after) return ["logout"];
  if (before || !after) return [];
  const recent = (t?: number) => t !== undefined && Math.abs(now - t) < FRESH_MS;
  if (!recent(lastSignIn)) return [];
  return [...(recent(created) ? ["user_registration"] : []), "login"];
}
