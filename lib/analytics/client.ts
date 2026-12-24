/**
 * عميل التحليلات (يطابق lib/core/analytics في التطبيق): يجمع الأحداث ويرسلها دفعات.
 * لا يرمي أبداً. بلا أي استيراد لـ Firebase كي يُختبر وحده.
 */
export interface Batch {
  v: 1;
  batchId: string;
  installId: string;
  sessionId: string;
  sessionSeconds: number;
  platform: "web";
  appVersion: string;
  country: string | null;
  events: { n: string; p: Record<string, string | number> }[];
}
export interface Reply { enabled: boolean; flushSeconds: number }
export class AnalyticsRejected extends Error {}

export interface ClientStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export interface ClientDeps {
  send(batch: Batch, options: { keepalive: boolean }): Promise<Reply>;
  /** localStorage: معرّف التثبيت المشترك بين الألسنة. */
  local: ClientStorage;
  /** sessionStorage: الجلسة والأحداث غير المرسلة لهذا اللسان. */
  session: ClientStorage;
  now(): number;
  newId(): string;
  every(ms: number, fn: () => void): () => void;
  /** يُستدعى عند بدء جلسة جديدة. */
  onNewSession?(): void;
}

const INSTALL_KEY = "analytics_install_id";
const STATE_KEY = "analytics_state_v1";
const MAX_QUEUE = 200;
const FLUSH_AT = 25;
const MAX_BATCH = 50;
const SESSION_GAP_MS = 30 * 60_000;
const HEARTBEAT_MS = 3 * 60_000;

interface State {
  sessionId: string | null;
  activeMs: number;
  awaySince: number | null;
  queue: Batch["events"];
  pending: Batch | null;
}

export function createAnalyticsClient(deps: ClientDeps) {
  const read = <T>(fn: () => T, fallback: T): T => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  let installId = read(() => deps.local.getItem(INSTALL_KEY), null);
  if (!installId) {
    installId = deps.newId();
    read(() => deps.local.setItem(INSTALL_KEY, installId!), undefined);
  }
  const state: State = {
    sessionId: null, activeMs: 0, awaySince: null, queue: [], pending: null,
    ...read(() => JSON.parse(deps.session.getItem(STATE_KEY) ?? "{}") as Partial<State>, {}),
  };

  let activeSince: number | null = null;
  let stopFlush: (() => void) | null = null;
  let stopHeartbeat: (() => void) | null = null;
  let flushSeconds = 60;
  let enabled = true;
  let offline = false;
  let sending: Promise<void> | null = null;
  let keepalive = false;
  let collecting: boolean | null = null;
  const listeners = new Set<(enabled: boolean) => void>();

  /** هل الجمع مُفعَّل على الخادم؛ المشترك المتأخر يسمع آخر قيمة. */
  function onEnabled(listener: (enabled: boolean) => void): () => void {
    listeners.add(listener);
    if (collecting !== null) listener(collecting);
    return () => void listeners.delete(listener);
  }

  const persist = () => read(() => deps.session.setItem(STATE_KEY, JSON.stringify(state)), undefined);
  const activeMs = () => state.activeMs + (activeSince === null ? 0 : deps.now() - activeSince);

  function stopTimers() {
    stopFlush?.();
    stopHeartbeat?.();
    stopFlush = stopHeartbeat = null;
  }
  function startTimers() {
    stopFlush?.();
    stopFlush = null;
    if (!enabled) return;
    stopFlush = deps.every(flushSeconds * 1000, () => void flush());
    stopHeartbeat ??= deps.every(HEARTBEAT_MS, () => {
      track("heartbeat");
      void flush();
    });
  }

  function track(n: string, p: Record<string, string | number> = {}) {
    if (!enabled) return;
    state.queue.push({ n, p });
    if (state.queue.length > MAX_QUEUE) state.queue.splice(0, state.queue.length - MAX_QUEUE);
    persist();
    // أثناء الانقطاع يتولى المؤقّت إعادة المحاولة وحده.
    if (state.queue.length >= FLUSH_AT && !offline) void flush();
  }

  async function send() {
    if (!enabled) return;
    do {
      if (!state.pending) {
        if (!state.queue.length) return;
        state.sessionId ??= deps.newId();
        state.pending = {
          v: 1,
          batchId: deps.newId(),
          installId: installId!,
          sessionId: state.sessionId,
          sessionSeconds: Math.floor(activeMs() / 1000),
          platform: "web",
          appVersion: "",
          country: null,
          events: state.queue.splice(0, MAX_BATCH),
        };
        persist();
      }
      try {
        const reply = await deps.send(state.pending, { keepalive });
        state.pending = null;
        offline = false;
        collecting = reply.enabled;
        listeners.forEach((l) => l(reply.enabled));
        if (!reply.enabled) {
          enabled = false;
          state.queue = [];
          stopTimers();
        } else if (reply.flushSeconds > 0 && reply.flushSeconds !== flushSeconds) {
          flushSeconds = reply.flushSeconds;
          if (activeSince !== null) startTimers();
        }
      } catch (error) {
        if (!(error instanceof AnalyticsRejected)) {
          offline = true;
          return;
        }
        state.pending = null;
      }
      persist();
    } while (enabled && state.queue.length >= FLUSH_AT);
  }

  function flush(): Promise<void> {
    sending ??= send().finally(() => {
      sending = null;
    });
    return sending;
  }

  function resume() {
    const now = deps.now();
    if (!state.sessionId || (state.awaySince !== null && now - state.awaySince > SESSION_GAP_MS)) {
      state.sessionId = deps.newId();
      state.activeMs = 0;
      deps.onNewSession?.();
      track("session_start");
    }
    state.awaySince = null;
    activeSince ??= now;
    persist();
    startTimers();
  }

  /** يرسل فوراً (تغيّر الحساب أو إخفاء الصفحة). */
  async function ping(): Promise<void> {
    track("heartbeat");
    await flush();
    // ربما كان إرسالٌ جارياً فبقي الحدث في الطابور.
    if (state.queue.length && !offline) await flush();
  }

  function background(): Promise<void> {
    const wasActive = activeSince !== null;
    if (activeSince !== null) state.activeMs = activeMs();
    activeSince = null;
    state.awaySince = deps.now();
    persist();
    stopTimers();
    keepalive = true;
    // مدّة الجلسة لا تصل إلا مع دفعة.
    return (wasActive ? ping() : flush()).finally(() => {
      keepalive = false;
    });
  }

  return { track, flush, resume, background, ping, onEnabled };
}

export type AnalyticsClient = ReturnType<typeof createAnalyticsClient>;
