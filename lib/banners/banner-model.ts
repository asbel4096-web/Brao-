import { webRouteOf } from "../notifications/web-route";

export const DEFAULT_MARKET = "LY";
export const LIVE_PLACEMENTS = ["home_hero", "web_home"] as const;
/** ليبيا UTC+2 بلا توقيت صيفي. */
export const LIBYA_OFFSET_MS = 7_200_000;

export interface Focus {
  x: number;
  y: number;
}

export interface VisibleBanner {
  id: string;
  imageUrl: string;
  mobileImageUrl?: string;
  title?: string;
  subtitle?: string;
  link?: string;
  destination?: { type: string; id?: string; url?: string };
  order: number;
  published: boolean;
  startMs: number | null;
  endMs: number | null;
  placements: string[];
  countries: string[];
  mobileFocus?: Focus;
  focus?: Focus;
}

/** Timestamp (toMillis / seconds) أو Date أو رقم أو نسخة JSON مخزّنة {seconds, nanoseconds}. */
export function toMs(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v instanceof Date) {
    const t = v.getTime();
    return Number.isFinite(t) ? t : null;
  }
  if (!v || typeof v !== "object") return null;
  const o = v as { toMillis?: unknown; seconds?: unknown; nanoseconds?: unknown };
  if (typeof o.toMillis === "function") {
    const t = (o.toMillis as () => unknown).call(v);
    return typeof t === "number" && Number.isFinite(t) ? t : null;
  }
  if (typeof o.seconds === "number" && Number.isFinite(o.seconds)) {
    const ns = typeof o.nanoseconds === "number" && Number.isFinite(o.nanoseconds) ? o.nanoseconds : 0;
    return o.seconds * 1000 + Math.floor(ns / 1e6);
  }
  return null;
}

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const nonEmpty = (v: unknown): string | undefined => {
  const s = str(v);
  return s ? s : undefined;
};

function focusOf(v: unknown): Focus | undefined {
  if (!v || typeof v !== "object") return undefined;
  const { x, y } = v as { x?: unknown; y?: unknown };
  if (typeof x !== "number" || typeof y !== "number") return undefined;
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return undefined;
  return { x, y };
}

function destinationOf(v: unknown): VisibleBanner["destination"] {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const { type, id, url } = v as Record<string, unknown>;
  if (typeof type !== "string" || !type) return undefined;
  const d: { type: string; id?: string; url?: string } = { type };
  if (typeof id === "string") d.id = id;
  if (typeof url === "string") d.url = url;
  return d;
}

/** قواعد القراءة B3 (مطابقة لقارئ التطبيق)؛ لا ترمي أبدًا. */
export function normalizeBanner(id: string, raw: Record<string, unknown>): VisibleBanner {
  const m: Record<string, unknown> = raw && typeof raw === "object" ? raw : {};
  const version = typeof m.schemaVersion === "number" ? m.schemaVersion : 0;

  let placements: string[] = [...LIVE_PLACEMENTS];
  if (Array.isArray(m.placements)) {
    const kept = m.placements.filter(
      (p): p is string => typeof p === "string" && (LIVE_PLACEMENTS as readonly string[]).includes(p),
    );
    if (kept.length > 0) placements = kept;
  }

  const countries = Array.isArray(m.countries)
    ? m.countries.filter((c): c is string => typeof c === "string" && /^[A-Z]{2}$/.test(c))
    : [];

  const out: VisibleBanner = {
    id,
    imageUrl: str(m.imageUrl) ?? "",
    order: typeof m.order === "number" && Number.isFinite(m.order) ? Math.trunc(m.order) : 0,
    published: version >= 2 || m.active === true,
    startMs: toMs(m.startAt) ?? toMs(m.startDate),
    endMs: toMs(m.endAt) ?? toMs(m.endDate),
    placements,
    countries,
  };
  const mobile = str(m.mobileImageUrl);
  if (mobile !== undefined) out.mobileImageUrl = mobile;
  const title = nonEmpty(m.title);
  if (title) out.title = title;
  const subtitle = nonEmpty(m.subtitle);
  if (subtitle) out.subtitle = subtitle;
  const link = str(m.link);
  if (link !== undefined) out.link = link;
  const destination = destinationOf(m.destination);
  if (destination) out.destination = destination;
  const mobileFocus = focusOf(m.mobileFocus);
  if (mobileFocus) out.mobileFocus = mobileFocus;
  const focus = focusOf(m.focus);
  if (focus) out.focus = focus;
  return out;
}

/** ظاهر: منشور، داخل نافذته نصف المفتوحة، الموضع والدولة مطابقان، وله صورة. */
export function isBannerVisible(b: VisibleBanner, nowMs: number, placement: string, country: string): boolean {
  if (!b.published) return false;
  if (b.startMs !== null && nowMs < b.startMs) return false;
  if (b.endMs !== null && nowMs >= b.endMs) return false;
  if (!b.placements.includes(placement)) return false;
  if (b.countries.length > 0 && !b.countries.includes(country)) return false;
  return Boolean(b.mobileImageUrl || b.imageUrl);
}

export function selectVisible(list: VisibleBanner[], nowMs: number, placement: string, country: string): VisibleBanner[] {
  return list
    .filter((b) => isBannerVisible(b, nowMs, placement, country))
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** الرابط: وجهة خارجية → url؛ وجهة أخرى → مسار الموقع وإلا link؛ بلا وجهة → link؛ '' → null. */
export function bannerHref(b: VisibleBanner): string | null {
  const d = b.destination;
  if (d) return webRouteOf(d) ?? (b.link || null);
  return b.link || null;
}

/** B10: object-position من نقطة التركيز؛ المركز افتراضيًا. */
export function objectPositionOf(f?: Focus): string {
  const x = f ? Math.round(f.x * 100) : 50;
  const y = f ? Math.round(f.y * 100) : 50;
  return `${x}% ${y}%`;
}

export function libyaDayKey(ms: number): string {
  return new Date(ms + LIBYA_OFFSET_MS).toISOString().slice(0, 10);
}
