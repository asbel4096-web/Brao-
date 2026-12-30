/** قائمة المستخدمين: من يستعمل التطبيق ومن يستعمل الموقع. بلا أي استيراد لـ Firebase كي تُختبر وحدها. */
export const PLACES = ["all", "app", "web", "app_only", "web_only", "both", "unknown"] as const;
export const ACTIVITIES = ["any", "online", "today", "7d", "30d", "inactive"] as const;
export type Place = (typeof PLACES)[number];
export type Activity = (typeof ACTIVITIES)[number];

export interface UserInput { uid: string; name: string; photo: string | null; lastSeenMs: number | null }
export interface ActorInput { platform?: string; lastActiveAtMs?: number; platformSeenMs?: Record<string, number> }
export type Presence = Record<string, Record<string, { platform: string; startedAt?: number }>> | null;

export interface Seen { lastMs: number; online: boolean; platform: string }
export interface UserRow {
  uid: string; name: string; photo: string | null;
  app: Seen | null; web: Seen | null;
  /** «آخر ظهور» القديم: لا يقول أين، ويُستعمل لمن لا نشاط مسجَّلاً له. */
  lastSeenMs: number | null;
}
export interface UserListPage {
  rows: UserRow[]; total: number; page: number; pages: number;
  places: Record<Place, number>; activities: Record<Activity, number>;
}

export const PAGE_SIZE = 50;
const DAY_MS = 86_400_000;
// A connection this old was not cleaned up; nobody keeps one socket for a day.
const STALE_MS = DAY_MS;
const libyaDay = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Africa/Tripoli" });

export function buildRows({ users, actors, presence, nowMs }: {
  users: UserInput[]; actors: Map<string, ActorInput>; presence: Presence; nowMs: number;
}): UserRow[] {
  return users.map((user) => {
    const actor = actors.get(user.uid);
    const times: Record<string, number> = { ...actor?.platformSeenMs };
    // Records written before times were kept per platform know only the last one.
    if (!Object.keys(times).length && actor?.platform && actor.lastActiveAtMs) times[actor.platform] = actor.lastActiveAtMs;
    const online = new Set<string>();
    for (const c of Object.values(presence?.[user.uid] ?? {})) {
      if (c.startedAt !== undefined && c.startedAt < nowMs - STALE_MS) continue;
      online.add(c.platform);
      times[c.platform] = nowMs;
    }
    const latest = (platforms: string[]): Seen | null => {
      const used = platforms.filter((p) => times[p]);
      if (!used.length) return null;
      const platform = used.reduce((a, b) => (times[b] > times[a] ? b : a));
      return { lastMs: times[platform], online: used.some((p) => online.has(p)), platform };
    };
    return { ...user, app: latest(["android", "ios"]), web: latest(["web"]) };
  });
}

function inPlace(r: UserRow, place: Place): boolean {
  switch (place) {
    case "all": return true;
    case "app": return !!r.app;
    case "web": return !!r.web;
    case "app_only": return !!r.app && !r.web;
    case "web_only": return !!r.web && !r.app;
    case "both": return !!r.app && !!r.web;
    case "unknown": return !r.app && !r.web;
  }
}

/** آخر نشاط في المكان المختار وحده: «يستعمل التطبيق + اليوم» يعني نشط على التطبيق اليوم. */
function seenIn(r: UserRow, place: Place): { lastMs: number; online: boolean } {
  const parts = place === "app" || place === "app_only" ? [r.app]
    : place === "web" || place === "web_only" ? [r.web] : [r.app, r.web];
  const old = place === "all" || place === "unknown" ? r.lastSeenMs ?? 0 : 0;
  return {
    lastMs: Math.max(old, ...parts.map((s) => s?.lastMs ?? 0)),
    online: parts.some((s) => s?.online),
  };
}

function isActive(r: UserRow, place: Place, activity: Activity, nowMs: number): boolean {
  const { lastMs, online } = seenIn(r, place);
  switch (activity) {
    case "any": return true;
    case "online": return online;
    case "today": return lastMs > 0 && libyaDay(lastMs) === libyaDay(nowMs);
    case "7d": return lastMs >= nowMs - 7 * DAY_MS;
    case "30d": return lastMs >= nowMs - 30 * DAY_MS;
    case "inactive": return lastMs < nowMs - 30 * DAY_MS;
  }
}

const plain = (s: string) => s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "")
  .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();

export function userList(rows: UserRow[], f: { place: Place; activity: Activity; q: string; page: number }, nowMs: number): UserListPage {
  const q = plain(f.q);
  const found = q ? rows.filter((r) => plain(r.name).includes(q)) : rows;
  const count = (place: Place, activity: Activity) =>
    found.filter((r) => inPlace(r, place) && isActive(r, place, activity, nowMs)).length;
  const matching = found
    .filter((r) => inPlace(r, f.place) && isActive(r, f.place, f.activity, nowMs))
    .map((r) => ({ r, at: seenIn(r, f.place) }))
    .sort((a, b) => Number(b.at.online) - Number(a.at.online) || b.at.lastMs - a.at.lastMs || a.r.name.localeCompare(b.r.name, "ar"))
    .map(({ r }) => r);
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, f.page), pages);
  return {
    rows: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: matching.length, page, pages,
    places: Object.fromEntries(PLACES.map((p) => [p, count(p, f.activity)])) as Record<Place, number>,
    activities: Object.fromEntries(ACTIVITIES.map((a) => [a, count(f.place, a)])) as Record<Activity, number>,
  };
}
