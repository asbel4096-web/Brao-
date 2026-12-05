/**
 * عدّ ظهور البانرات ونقراتها في الموقع (B12) — منطق خالص بلا متصفح ولا Firebase، ومختبر وحده.
 * الإرسال الفعلي عبر الدالة bannerTrack في track-send.ts.
 */

export interface TrackEvent {
  b: string;
  t: "imp" | "click";
  p: "web_home";
  first?: boolean;
}

export interface TrackPayload {
  v: 1;
  src: "web";
  country: string | null;
  events: TrackEvent[];
}

/** أدوار الطاقم التسعة نفسها في الخادم؛ bannerTrack يتجاهل كل طلب يحمل أحدها. */
export const STAFF_ROLES: readonly string[] = [
  "super_admin",
  "admin",
  "moderator",
  "support",
  "analytics",
  "finance",
  "marketing",
  "content_editor",
  "campaign_manager",
];

/** Claim `role` في رمز الدخول لحساب موظف؟ (لا يُحسب ظهوره ولا نقراته). */
export function isStaffClaim(role: unknown): boolean {
  return typeof role === "string" && STAFF_ROLES.includes(role);
}

export interface KeyValueStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

/** الوصول اليومي: `{"day": "YYYY-MM-DD", "ids": [...]}`، ويبدأ من جديد مع اليوم الليبي الجديد. */
export const REACH_KEY = "bratsho:banner-reach:v1";

function idsOfDay(raw: string | null, day: string): string[] {
  if (!raw) return [];
  try {
    const saved = JSON.parse(raw) as { day?: unknown; ids?: unknown } | null;
    if (saved && saved.day === day && Array.isArray(saved.ids)) {
      return saved.ids.filter((id): id is string => typeof id === "string");
    }
  } catch {
    /* قيمة تالفة: قائمة جديدة */
  }
  return [];
}

/** true في أول ظهور للبانر في اليوم الليبي؛ أي خطأ في التخزين → false. */
export function markFirst(store: KeyValueStore, bannerId: string, day: string): boolean {
  try {
    const ids = idsOfDay(store.getItem(REACH_KEY), day);
    if (ids.includes(bannerId)) return false;
    ids.push(bannerId);
    store.setItem(REACH_KEY, JSON.stringify({ day, ids }));
    return true;
  } catch {
    return false;
  }
}

export interface TrackQueueOptions {
  /** دولة الزائر للإحصائيات، أو null إن لم تُعرف (يسجّلها الخادم XX). */
  country: () => string | null;
  maxQueue?: number;
  flushAt?: number;
  flushEvery?: number;
  /** للاختبار: دالتا المؤقت (الافتراضي setTimeout / clearTimeout). */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

const CHUNK_EVENTS = 50;
const CHUNK_BANNERS = 20;

/** دفعة متتالية من start: حتى 50 حدثاً و20 بانراً مختلفاً. */
function nextChunk(all: TrackEvent[], start: number): TrackEvent[] {
  const ids = new Set<string>();
  const out: TrackEvent[] = [];
  for (let i = start; i < all.length && out.length < CHUNK_EVENTS; i++) {
    const e = all[i];
    if (!ids.has(e.b) && ids.size >= CHUNK_BANNERS) break;
    ids.add(e.b);
    out.push(e);
  }
  return out;
}

/**
 * طابور الأحداث في الذاكرة: يُرسَل عند 20 حدثاً، وكل 30 ثانية (والمؤقت يعمل فقط ما دامت هناك
 * أحداث)، وعند استدعاء flush. عند الفشل يبقى أحدث 200 حدث ويُعاد الإرسال لاحقاً. لا يرمي أبداً.
 */
export class TrackQueue {
  private queue: TrackEvent[] = [];
  private timer: { handle: unknown } | null = null;
  private flushing = false;
  private readonly send: (payload: TrackPayload) => Promise<void>;
  private readonly country: () => string | null;
  private readonly maxQueue: number;
  private readonly flushAt: number;
  private readonly flushEvery: number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  constructor(send: (payload: TrackPayload) => Promise<void>, opts?: TrackQueueOptions) {
    this.send = send;
    this.country = opts?.country ?? (() => null);
    this.maxQueue = opts?.maxQueue ?? 200;
    this.flushAt = opts?.flushAt ?? 20;
    this.flushEvery = opts?.flushEvery ?? 30_000;
    this.setTimer = opts?.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts?.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  }

  push(e: TrackEvent): void {
    this.queue.push(e);
    this.trim();
    if (this.queue.length >= this.flushAt) void this.flush();
    else this.arm();
  }

  async flush(): Promise<void> {
    if (this.flushing || this.queue.length === 0) return;
    this.disarm();
    this.flushing = true;
    const pending = this.queue;
    this.queue = [];
    let sent = 0;
    try {
      while (sent < pending.length) {
        const events = nextChunk(pending, sent);
        await this.send({ v: 1, src: "web", country: this.countryNow(), events });
        sent += events.length;
      }
    } catch {
      // غير المرسَل أولاً ثم ما وصل أثناء الإرسال؛ يسقط الأقدم.
      this.queue = pending.slice(sent).concat(this.queue);
      this.trim();
    } finally {
      this.flushing = false;
      this.arm();
    }
  }

  size(): number {
    return this.queue.length;
  }

  private countryNow(): string | null {
    try {
      return this.country();
    } catch {
      return null;
    }
  }

  private trim(): void {
    const extra = this.queue.length - this.maxQueue;
    if (extra > 0) this.queue.splice(0, extra);
  }

  private arm(): void {
    if (this.timer || this.queue.length === 0) return;
    const handle = this.setTimer(() => {
      this.timer = null;
      void this.flush();
    }, this.flushEvery);
    this.timer = { handle };
  }

  private disarm(): void {
    if (!this.timer) return;
    const { handle } = this.timer;
    this.timer = null;
    this.clearTimer(handle);
  }
}
