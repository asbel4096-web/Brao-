/**
 * Recharge cards, staff dashboard (2026-12-27): the rules of /admin/recharge-cards.
 *
 * No Firebase import here: unit-tested with node --test (tsconfig.recharge-unit.json +
 * tests/wallet/recharge-admin.test.cjs). The server (functions/src/rechargeCards) re-checks everything.
 *
 * Nothing here holds a PIN except the bytes of a back print file, on their way to the browser's download.
 */
import { newIdempotencyKey } from "./user-wallet";
import { asciiDigits, base64ToBlob, isRefusal, statusLabel, type RechargeStatus } from "./recharge";
import type {
  RechargeBatchRow,
  RechargeBatchStatus,
  RechargeBucket,
  RechargeCardFilters,
  RechargeCardStatus,
} from "./recharge-callables";

export const DENOMINATIONS = [50, 100, 150, 200, 250, 350, 400, 450, 500] as const;
export const CARD_STATUSES: readonly RechargeCardStatus[] = ["inactive", "unused", "redeemed", "disabled", "expired"];
export const MAX_BATCH = 1000;
export const MAX_NOTE = 200;
export const CARDS_PER_FILE = 250;

// ============================ texts ============================

export const num = (n: number): string => n.toLocaleString("en-US");
export const money = (n: number): string => `${num(n)} د.ل`;

/** A batch id or serial inside an Arabic sentence: without the isolates its parts change places. */
export const ltr = (s: string): string => `\u2066${s}\u2069`;

const LIBYA_OFFSET_MS = 2 * 3600 * 1000;
const libyaIso = (ms: number): string => new Date(ms + LIBYA_OFFSET_MS).toISOString();
/** The date in Libya, as printed on the cards. */
export const libyaDay = (ms: number): string => libyaIso(ms).slice(0, 10).replace(/-/g, "/");
export const libyaMinute = (ms: number): string => `${libyaDay(ms)} ${libyaIso(ms).slice(11, 16)}`;

export const BATCH_STATUS_LABELS: Record<RechargeBatchStatus, string> = {
  generating: "لم يكتمل إنشاؤها",
  generated: "جاهزة للطباعة",
  printed: "مطبوعة، بانتظار التفعيل",
  active: "مفعّلة",
  disabled: "موقوفة",
};

// ============================ typed inputs ============================

export function parseCount(raw: string): number | null {
  const s = asciiDigits(raw).trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAX_BATCH ? n : null;
}

const compact = (raw: string): string => asciiDigits(raw).toUpperCase().replace(/[\s-]/g, "");

/** A whole serial with or without its dashes and «BC», or null: a PIN typed here by mistake is never sent. */
export function parseSerialInput(raw: string): string | null {
  const m = /^(?:BC)?(20\d{2})([A-Z0-9]{4})(\d{4})$/.exec(compact(raw));
  return m && `BC-${m[1]}-${m[2]}-${m[3]}`;
}

export function parseBatchIdInput(raw: string): string | null {
  const m = /^(?:BC)?(20\d{2})([A-Z0-9]{4})$/.exec(compact(raw));
  return m && `${m[1]}-${m[2]}`;
}

// ============================ filters ============================

export const NO_FILTERS: RechargeCardFilters = { denomination: null, status: null, batchId: null };

/** The report's address holds the filters only: no serial, no name. */
export function reportQuery({ denomination, status, batchId }: RechargeCardFilters): string {
  const q = new URLSearchParams();
  if (denomination) q.set("denomination", String(denomination));
  if (status) q.set("status", status);
  if (batchId) q.set("batch", batchId);
  const s = q.toString();
  return s && `?${s}`;
}

/** The filters of a report's address. Null if one is wrong: without it the report would show other cards. */
export function filtersFromQuery(q: Record<string, string | string[] | undefined>): RechargeCardFilters | null {
  const denomination = DENOMINATIONS.find((d) => String(d) === q.denomination) ?? null;
  const status = CARD_STATUSES.find((s) => s === q.status) ?? null;
  const batchId = typeof q.batch === "string" ? parseBatchIdInput(q.batch) : null;
  if ((q.denomination && !denomination) || (q.status && !status) || (q.batch && !batchId)) return null;
  return { denomination, status, batchId };
}

export function filtersText({ denomination, status, batchId }: RechargeCardFilters): string {
  const parts = [
    status && `الحالة: ${statusLabel(status)}`,
    denomination && `القيمة: ${money(denomination)}`,
    batchId && `الدفعة: ${ltr(batchId)}`,
  ].filter(Boolean);
  return parts.join("، ") || "كل البطاقات";
}

// ============================ the switch ============================

/**
 * Which of «تشغيل» and «إيقاف» to offer; null while asking. Off while the wallet is off says nothing about the
 * switch itself, so both. Unknown: only stopping, which must always be possible.
 */
export function switchButtons(
  status: RechargeStatus | null, { isSuperAdmin, walletOff }: { isSuperAdmin: boolean; walletOff: boolean },
): { on: boolean; off: boolean } {
  return {
    on: isSuperAdmin && status === "off",
    off: isSuperAdmin && (status === "on" || status === "unknown" || (status === "off" && walletOff)),
  };
}

// ============================ batches ============================

/**
 * Why a batch has no «تفعيل», or no «استكمال التفعيل» after an interrupted activation, or null.
 * The server does not say who downloaded: the last reason names both.
 */
export function activationNote(
  row: Pick<RechargeBatchRow, "status" | "canActivate" | "pinsErased" | "expiresAtMs" | "cardsActivated" | "createdBy">,
  nowMs: number,
  uid: string | null = null,
): string | null {
  if (row.status === "active" && row.cardsActivated === false) {
    if (nowMs > row.expiresAtMs) return "انتهت صلاحية هذه الدفعة، ولا يمكن استكمال تفعيلها.";
    return row.createdBy === uid
      ? "لم يكتمل التفعيل بعد. يجب أن يكمله مدير آخر لم ينشئ الدفعة ولم ينزّل ملفاتها."
      : null;
  }
  if (row.status !== "printed" || row.canActivate) return null;
  if (!row.pinsErased) return "لم يكتمل حذف الرموز، أكمله أولاً.";
  if (nowMs > row.expiresAtMs) return "انتهت صلاحية هذه الدفعة، ولا يمكن تفعيلها.";
  return "يجب أن يفعّلها مدير آخر لم ينشئها ولم ينزّل ملفاتها.";
}

/** An activation that did not reach every card. The row does not name who downloaded: the server refuses them. */
export const canFinishActivation = (
  row: Pick<RechargeBatchRow, "status" | "cardsActivated" | "createdBy" | "expiresAtMs">, uid: string | null, nowMs: number,
): boolean => row.status === "active" && row.cardsActivated === false && row.createdBy !== uid && nowMs <= row.expiresAtMs;

/** What is known about a part's back file. The server records a download before it answers: the file may be lost after that. */
export function backFileNote(recorded: boolean, failed: boolean): { state: "missing" | "recorded" | "failed"; text: string } {
  if (failed) return { state: "failed", text: "قد لا يكون ملف الظهر وصل إليك. نزّله من جديد." };
  return recorded ? { state: "recorded", text: "سُجّل تنزيل ملف الظهر" } : { state: "missing", text: "لم يُنزّل ملف الظهر" };
}

export interface BatchInput {
  denomination: number;
  count: number;
  note: string;
}

export interface BatchAttempt extends BatchInput {
  key: string;
  /** A request was sent and its result is not known: the batch may exist. */
  unconfirmed: boolean;
}

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const ATTEMPT_KEY = "bratsho:recharge-batch-attempt";

/**
 * Creates batches with one key per attempt, kept until it succeeds. The attempt (value, count, note, key;
 * nothing secret) is also in the tab's storage, because a recent sign-in may be asked for in the middle:
 * without the key, the repeat after signing in could make a second batch.
 */
export function createBatchMaker<R>({ uid, storage, create, mint = newIdempotencyKey }: {
  uid: string;
  storage: TabStorage;
  create: (input: BatchInput & { idempotencyKey: string }) => Promise<R>;
  mint?: () => string;
}) {
  let pending = read();

  function read(): BatchAttempt | null {
    try {
      const v = JSON.parse(storage.getItem(ATTEMPT_KEY) ?? "null");
      if (!v || v.uid !== uid || typeof v.key !== "string" || !v.key || typeof v.note !== "string") return null;
      if (typeof v.denomination !== "number" || typeof v.count !== "number") return null;
      return { denomination: v.denomination, count: v.count, note: v.note, key: v.key, unconfirmed: v.unconfirmed === true };
    } catch {
      return null;
    }
  }

  function keep(attempt: BatchAttempt | null) {
    pending = attempt;
    try {
      if (attempt) storage.setItem(ATTEMPT_KEY, JSON.stringify({ uid, ...attempt }));
      else storage.removeItem(ATTEMPT_KEY);
    } catch {
      // Storage may be blocked: the attempt then lives as long as the page.
    }
  }

  async function submit({ denomination, count, note }: BatchInput): Promise<R> {
    const same = pending && pending.denomination === denomination && pending.count === count && pending.note === note;
    const attempt = same && pending ? pending : { denomination, count, note, key: mint(), unconfirmed: false };
    keep({ ...attempt, unconfirmed: true }); // true if the page closes now
    try {
      const result = await create({ denomination, count, note, idempotencyKey: attempt.key });
      keep(null);
      return result;
    } catch (e) {
      if (isRefusal(e)) keep(attempt);
      throw e;
    }
  }

  return { pending: () => pending, submit, forget: () => keep(null) };
}

// ============================ lists ============================

export interface PagedState<T> {
  status: "loading" | "ok" | "failed";
  items: T[];
  hasMore: boolean;
  loadingMore: boolean;
  /** The loaded pages are being asked for again; `more` waits. */
  refreshing: boolean;
}

type FetchPage<Q, T> = (query: Q, cursor: string | null) => Promise<{ items: T[]; nextCursor: string | null }>;

/**
 * A list that grows by cursor. Only the newest request counts: an answer for an earlier filter is ignored.
 * `keyOf` names a row: a refresh then goes on until the last row shown before is there again.
 */
export function createPagedList<Q, T>(fetchPage: FetchPage<Q, T>, onError: (e: unknown) => void, keyOf?: (item: T) => string | number) {
  let state: PagedState<T> = { status: "loading", items: [], hasMore: false, loadingMore: false, refreshing: false };
  let query: Q;
  let cursor: string | null = null;
  /** Pages on the screen. */
  let pages = 0;
  let turn = 0;
  const listeners = new Set<() => void>();
  const set = (change: Partial<PagedState<T>>) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };

  async function load(q: Q): Promise<void> {
    query = q;
    const mine = ++turn;
    set({ status: "loading", items: [], hasMore: false, loadingMore: false, refreshing: false });
    try {
      const page = await fetchPage(query, null);
      if (mine !== turn) return;
      cursor = page.nextCursor;
      pages = 1;
      set({ status: "ok", items: page.items, hasMore: cursor !== null });
    } catch (e) {
      if (mine !== turn) return;
      set({ status: "failed" });
      onError(e);
    }
  }

  /** Every loaded page again. The rows on the screen stay until all have arrived, and also if one fails. */
  async function refresh(): Promise<void> {
    if (state.status !== "ok") return load(query);
    const mine = ++turn;
    const wanted = pages + (state.loadingMore ? 1 : 0); // a page that was on its way is brought as well
    const last = keyOf && state.items.length > 0 ? keyOf(state.items[state.items.length - 1]) : null;
    set({ loadingMore: false, refreshing: true });
    try {
      const items: T[] = [];
      let next: string | null = null;
      let got = 0;
      // One page beyond, if new rows at the top pushed the last one down: its dialog may be open.
      const pushedDown = () => got === wanted && last !== null && !items.some((item) => keyOf?.(item) === last);
      do {
        const page = await fetchPage(query, next);
        if (mine !== turn) return;
        items.push(...page.items);
        next = page.nextCursor;
        got++;
      } while (next !== null && (got < wanted || pushedDown()));
      cursor = next;
      pages = got;
      set({ items, hasMore: cursor !== null, refreshing: false });
    } catch (e) {
      if (mine !== turn) return;
      set({ refreshing: false });
      onError(e);
    }
  }

  async function more(): Promise<void> {
    if (state.status !== "ok" || state.loadingMore || state.refreshing || cursor === null) return;
    const mine = ++turn;
    set({ loadingMore: true });
    try {
      const page = await fetchPage(query, cursor);
      if (mine !== turn) return;
      cursor = page.nextCursor;
      pages++;
      set({ items: [...state.items, ...page.items], hasMore: cursor !== null, loadingMore: false });
    } catch (e) {
      if (mine !== turn) return;
      set({ loadingMore: false });
      onError(e);
    }
  }

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    load,
    refresh,
    more,
    patch: (change: (item: T) => T) => set({ items: state.items.map(change) }),
  };
}

// ============================ report ============================

export const REPORT_MAX = 1000;
/** The server refuses an Excel file of more cards (EXPORT_MAX in functions/src/rechargeCards/admin.ts). */
export const EXPORT_MAX = 20_000;

/** Up to `max` rows, page by page. `onProgress` returns false to stop (the page was left): the answer is then null. */
export async function loadUpTo<T>(
  fetchPage: (cursor: string | null) => Promise<{ items: T[]; nextCursor: string | null }>,
  max: number,
  onProgress: (loaded: number) => boolean,
): Promise<{ rows: T[]; more: boolean } | null> {
  const rows: T[] = [];
  let cursor: string | null = null;
  do {
    const page = await fetchPage(cursor);
    rows.push(...page.items);
    cursor = page.nextCursor;
    if (!onProgress(rows.length)) return null;
  } while (cursor !== null && rows.length < max);
  return { rows: rows.slice(0, max), more: cursor !== null || rows.length > max };
}

export interface RechargeSummary {
  total: RechargeBucket;
  byDenomination: Record<string, RechargeBucket>;
}

/** The totals of `count(denomination, status)` cards. `generated` is the sum of the states, as on the server. */
function summaryFrom(count: (denomination: number, status: RechargeCardStatus) => number): RechargeSummary {
  const bucket = (denominations: readonly number[]): RechargeBucket => {
    const sum = (statuses: readonly RechargeCardStatus[]) => {
      const total = { count: 0, value: 0 };
      for (const d of denominations) {
        for (const s of statuses) {
          total.count += count(d, s);
          total.value += count(d, s) * d;
        }
      }
      return total;
    };
    const states = CARD_STATUSES.map((s) => [s, sum([s])]);
    return { generated: sum(CARD_STATUSES), ...Object.fromEntries(states) };
  };
  return {
    total: bucket(DENOMINATIONS),
    byDenomination: Object.fromEntries(DENOMINATIONS.map((d) => [String(d), bucket([d])])),
  };
}

/** The part of the server's totals that the value and status filters leave. A batch needs its rows instead. */
export const narrowSummary = (all: RechargeSummary, { denomination, status }: RechargeCardFilters): RechargeSummary =>
  summaryFrom((d, s) =>
    (denomination && d !== denomination) || (status && s !== status) ? 0 : all.byDenomination[d]?.[s]?.count ?? 0);

export const summaryOfRows = (rows: { denomination: number; status: RechargeCardStatus }[]): RechargeSummary => {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(`${r.denomination} ${r.status}`, (counts.get(`${r.denomination} ${r.status}`) ?? 0) + 1);
  return summaryFrom((d, s) => counts.get(`${d} ${s}`) ?? 0);
};

// ============================ files ============================

export const PDF_TYPE = "application/pdf";
export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

interface SaveDeps {
  createElement(tag: "a"): Pick<HTMLAnchorElement, "href" | "download" | "click">;
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
  later(action: () => void, ms: number): void;
}

const browserDeps = (): SaveDeps => ({
  createElement: (tag) => document.createElement(tag),
  createObjectURL: (blob) => URL.createObjectURL(blob),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
  later: (action, ms) => void setTimeout(action, ms),
});

/** The browser may read the file only after click() returns, and a large one takes time. */
const REVOKE_AFTER_MS = 60_000;

/** The browser does not say whether the file was saved, so nobody is told that it was. */
export const FILE_STARTED = "بدأ تنزيل الملف، افتحه وتأكد منه";

/** Hands a file to the browser's download and forgets it a minute later: a back file holds live PINs. */
export function saveFile(file: { filename: string; base64: string }, type: string, deps: SaveDeps = browserDeps()): void {
  const url = deps.createObjectURL(base64ToBlob(file.base64, type));
  try {
    const link = deps.createElement("a");
    link.href = url;
    link.download = file.filename;
    link.click();
  } finally {
    deps.later(() => deps.revokeObjectURL(url), REVOKE_AFTER_MS);
  }
}
