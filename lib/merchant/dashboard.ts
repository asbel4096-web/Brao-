/**
 * «متجري» before it is drawn. The server decides the state and the buttons of a listing (contracts: merchantDashboard); this reads its answer,
 * narrows the list and names things. Nothing here changes a listing: see ./dashboard-client.ts.
 */
type Doc = Record<string, unknown>;

export const SOURCES = ["listings", "electronics", "real_estate"] as const;
export type Source = (typeof SOURCES)[number];
const STATE_LABELS = {
  active: "نشط", review: "قيد المراجعة", fix: "يحتاج تعديلاً", paused: "متوقف", quota: "أوقفته الحصة", expired: "منتهٍ", sold: "مباع",
  blocked: "أوقفته الإدارة", hidden: "غير ظاهر",
};
const ACTION_LABELS = { edit: "تعديل", pause: "إيقاف", republish: "إعادة نشر", renew: "تجديد", sold: "تم البيع", unsold: "إعادة للبيع" };
const ATTENTION_LABELS = {
  store_suspended: "أوقفت الإدارة متجرك", store_rejected: "لم يُقبل متجرك", store_change_rejected: "لم يُقبل تعديل متجرك", appointments: "مواعيد جديدة",
  offers: "عروض أسعار تنتظر ردك", chats: "محادثات غير مقروءة", fix: "إعلانات تحتاج تعديلاً", quota: "إعلانات أوقفتها الحصة",
  expiring: "إعلانات انتهت أو قاربت", subscription: "اشتراك ينتهي قريباً",
};
export type State = keyof typeof STATE_LABELS;
export type Action = keyof typeof ACTION_LABELS;
export const STATES = Object.keys(STATE_LABELS) as State[];
export const CAP = 500;
const WARN_MS = 7 * 86_400_000;

const has = (map: object, id: unknown): boolean => typeof id === "string" && Object.prototype.hasOwnProperty.call(map, id);
const labelIn = (map: Record<string, string>) => (id: string) => (has(map, id) ? map[id] : "");
export const stateLabel = labelIn(STATE_LABELS), actionLabel = labelIn(ACTION_LABELS), attentionLabel = labelIn(ATTENTION_LABELS);

export interface Row {
  source: Source; id: string; department: string; title: string; image: string; price: number; state: State; reason: string | null;
  views: number; contacts: number; createdAt: number | null; expiresAt: number | null; actions: Action[]; vin: string; partNumber: string;
}
export interface SectionFigures {
  department: string; views: number; contacts: number; days: number | null; since: string | null;
  top: { source: Source; id: string; title: string; views: number }[];
}
export interface Attention { key: string; count: number; target?: string }
export interface Dashboard {
  now: number;
  merchant: { name: string; logo: string | null; status: string } | null;
  attention: Attention[]; counts: Record<State, number>; rows: Row[]; truncated: Source[]; failed: string[];
  followers: number | null;
  store: { visits: number; contacts: number; daily: { day: string; visits: number }[] } | null;
  sections: SectionFigures[];
}

const obj = (v: unknown): Doc | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Doc) : null);
const objs = (v: unknown): Doc[] => (Array.isArray(v) ? v.map(obj).filter((x): x is Doc => x !== null) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isSource = (v: unknown): v is Source => (SOURCES as readonly unknown[]).includes(v);

/** A missing or strange part never throws: an unknown button is left out, and a listing of an unknown state is shown without a promise. */
export function parseDashboard(raw: unknown): Dashboard {
  const d = obj(raw) ?? {}, m = obj(d.merchant), counts = obj(d.counts) ?? {}, store = obj(d.store);
  return {
    now: numOrNull(d.now) ?? Date.now(),
    merchant: m && { name: str(m.name), logo: str(m.logo) || null, status: str(m.status) },
    attention: objs(d.attention).filter((a) => has(ATTENTION_LABELS, a.key) && num(a.count) > 0)
      .map((a) => ({ key: str(a.key), count: num(a.count), ...(str(a.target) && { target: str(a.target) }) })),
    counts: Object.fromEntries(STATES.map((s) => [s, num(counts[s])])) as Record<State, number>,
    rows: objs(d.rows).filter((r) => isSource(r.source) && str(r.id)).map((r) => ({
      source: r.source as Source, id: str(r.id), department: str(r.department), title: str(r.title), image: str(r.image), price: num(r.price),
      state: has(STATE_LABELS, r.state) ? (r.state as State) : "hidden", reason: str(r.reason) || null, views: num(r.views), contacts: num(r.contacts),
      createdAt: numOrNull(r.createdAt), expiresAt: numOrNull(r.expiresAt),
      actions: (Array.isArray(r.actions) ? r.actions : []).filter((a): a is Action => has(ACTION_LABELS, a)), vin: str(r.vin), partNumber: str(r.partNumber),
    })),
    truncated: (Array.isArray(d.truncated) ? d.truncated : []).filter(isSource),
    failed: (Array.isArray(d.failed) ? d.failed : []).filter((f): f is string => typeof f === "string"),
    followers: numOrNull(d.followers),
    store: store && { visits: num(store.visits), contacts: num(store.contacts), daily: objs(store.daily).map((x) => ({ day: str(x.day), visits: num(x.visits) })) },
    sections: objs(d.sections).filter((s) => str(s.department)).map((s) => ({
      department: str(s.department), views: num(s.views), contacts: num(s.contacts), days: numOrNull(s.days), since: str(s.since) || null,
      top: objs(s.top).filter((t) => isSource(t.source) && str(t.id)).map((t) => ({ source: t.source as Source, id: str(t.id), title: str(t.title), views: num(t.views) })),
    })),
  };
}

/* ------------------------------ the list ------------------------------ */
export const GROUPS = [
  { id: "all", label: "الكل" }, { id: "active", label: "نشط" }, { id: "review", label: "قيد المراجعة" }, { id: "fix", label: "يحتاج تعديلاً" },
  { id: "off", label: "متوقف أو منتهٍ" }, { id: "quota", label: "أوقفته الحصة" }, { id: "expiring", label: "انتهى أو قارب" },
] as const;
export type Group = (typeof GROUPS)[number]["id"];
export interface Filter { text: string; department: string | null; group: Group }
export const groupOf = (v: unknown): Group => GROUPS.find((g) => g.id === v)?.id ?? "all";

export const endsSoon = (r: Row, now: number) => r.state === "active" && r.expiresAt !== null && r.expiresAt - now <= WARN_MS;
const OFF: State[] = ["paused", "quota", "expired"];
const inGroup = (r: Row, g: Group, now: number): boolean =>
  g === "all" || (g === "off" ? OFF.includes(r.state) : g === "expiring" ? r.state === "expired" || endsSoon(r, now) : r.state === g);

/** Letters and digits only, so "04E 115 561-H" is found however it is typed. */
const plain = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function filterRows(rows: Row[], f: Filter, now: number): Row[] {
  const wanted = plain(f.text);
  return rows.filter((r) => (f.department === null || r.department === f.department) && inGroup(r, f.group, now)
    && (!wanted || [r.title, r.vin, r.partNumber].some((x) => plain(x).includes(wanted))));
}

/* ------------------------------ words and links ------------------------------ */
const dayText = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("ar-LY-u-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const sinceText = (s: SectionFigures): string =>
  s.days === null ? `منذ نشر الإعلانات.${s.since ? ` يُحسب بانتظام منذ ${dayText(s.since)}` : ""}` : s.since ? `يبدأ العد من ${dayText(s.since)}` : `آخر ${s.days} يوماً`;

const PAGES: Record<Source, { view: string; edit: (id: string) => string }> = {
  listings: { view: "/listings/", edit: (id) => `/my-listings/${id}/edit` },
  electronics: { view: "/electronics/", edit: (id) => `/electronics/edit/${id}` },
  real_estate: { view: "/real-estate/", edit: (id) => `/real-estate/edit/${id}` },
};
type Place = Pick<Row, "source" | "id">;
export const rowHref = (r: Place) => PAGES[r.source].view + encodeURIComponent(r.id);
export const editHref = (r: Place) => PAGES[r.source].edit(encodeURIComponent(r.id));
/** Where the rest is done: deleting, promoting, and the appeal of one that staff stopped. */
export const moreHref = (r: Row) =>
  r.source !== "listings" ? rowHref(r) : r.state === "blocked" ? `/moderation/listing/${encodeURIComponent(r.id)}` : "/my-listings";

/** Empty for the store itself: its form opens in the page. */
export function attentionHref(key: string, target?: string): string {
  switch (key) {
    case "appointments": return "/dealer/appointments";
    case "offers": return "/electronics/deals";
    case "chats": return "/messages";
    case "fix": case "quota": case "expiring": return `/my-store/listings?group=${key}`;
    case "subscription": return target === "real_estate" ? "/real-estate/package" : "/electronics/my-store";
    default: return "";
  }
}
