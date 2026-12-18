/**
 * Wallet Task 12 (2026-12-18): pure helpers of the user's wallet pages (/wallet, /wallet/transactions
 * and the top-up / transfer / boost / plans sheets).
 *
 * No Firebase import here, so the rules are unit-tested with node --test
 * (tsconfig.wallet-user-unit.json + tests/wallet/user-wallet.test.cjs). They mirror the app's wallet
 * screens (lib/features/wallet/wallet_repository.dart, Task 11) and the callables in
 * functions/src/wallet.ts and walletAdmin.ts; the server re-checks everything.
 */
import { adjustAttemptKey, adjustKeyAfter, newIdempotencyKey, type KeptKey } from "./admin-finance";

export { newIdempotencyKey, type KeptKey };

// ============================ idempotency key (every money button) ============================

/** The inputs of one money attempt; JSON keeps the fields apart. */
export function attemptSignature(...parts: Array<string | number>): string {
  return JSON.stringify(parts);
}

/**
 * The key for this attempt: the kept one while the inputs are unchanged after a failure (a call
 * whose reply was lost is never run twice), else a new one. Same rule as the control center (10a I2).
 */
export function attemptKey(kept: KeptKey | null, sig: string, mint: () => string = newIdempotencyKey): KeptKey {
  return adjustAttemptKey(kept, sig, mint);
}

/** After the call: kept on failure, cleared on success and on any edit of the inputs. */
export function keyAfter(kept: KeptKey | null, event: "success" | "failure" | "edit"): KeptKey | null {
  return adjustKeyAfter(kept, event);
}

// ============================ top-up methods (walletGetTopupMethods) ============================

export type UserTopupMethod = { id: string; label: string; account: string; instructions: string };

export type TopupOptions = {
  methods: UserTopupMethod[];
  /** From the callable's response (config/wallet), else the server defaults. */
  minTopup: number;
  maxTopup: number;
};

/** The server's defaults (functions/src/walletCore/config.ts DEFAULT_WALLET_CONFIG). */
export const DEFAULT_MIN_TOPUP = 5;
export const DEFAULT_MAX_TOPUP = 5000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const posInt = (v: unknown): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null;

/**
 * True for a card-rail method. The callable never returns one today (its methods are manual only),
 * but if a later one is marked `type`/`kind` "card", it stays hidden while cards.enabled is false.
 */
function isCardMethod(m: Record<string, unknown>): boolean {
  return m.type === "card" || m.kind === "card" || m.id === "card";
}

/**
 * The walletGetTopupMethods response `{methods, minTopup, maxTopup}` as the sheet shows it:
 * methods with string id/label/account only; card methods hidden unless `cards.enabled === true`
 * (never true in this plan, and the callable does not send `cards`, so they are always hidden).
 */
export function parseTopupOptions(resp: unknown): TopupOptions {
  const r = isObj(resp) ? resp : {};
  const cardsEnabled = isObj(r.cards) && r.cards.enabled === true;
  const methods: UserTopupMethod[] = [];
  for (const m of Array.isArray(r.methods) ? r.methods : []) {
    if (!isObj(m)) continue;
    if (typeof m.id !== "string" || typeof m.label !== "string" || typeof m.account !== "string") continue;
    if (!m.id.trim() || !m.label.trim()) continue;
    if (isCardMethod(m) && !cardsEnabled) continue;
    methods.push({
      id: m.id,
      label: m.label,
      account: m.account,
      instructions: typeof m.instructions === "string" ? m.instructions : "",
    });
  }
  let minTopup = posInt(r.minTopup) ?? DEFAULT_MIN_TOPUP;
  let maxTopup = posInt(r.maxTopup) ?? DEFAULT_MAX_TOPUP;
  if (minTopup > maxTopup) [minTopup, maxTopup] = [maxTopup, minTopup];
  return { methods, minTopup, maxTopup };
}

export const TOPUP_UNAVAILABLE = "الشحن غير متاح حالياً";
export const TOPUP_SENT = "تم إرسال طلبك وسيُراجع";

/** An integer amount min..max typed in ASCII digits: the number, or an Arabic error. */
export function parseTopupAmount(raw: string, min: number, max: number): { amount: number } | { error: string } {
  const s = raw.trim();
  if (!/^\d{1,9}$/.test(s)) return { error: "أدخل مبلغاً صحيحاً بالأرقام" };
  const amount = Number(s);
  if (amount < min || amount > max) return { error: `المبلغ يجب أن يكون بين ${min} و${max} د.ل` };
  return { amount };
}

/** The sender reference as the server counts it (control/invisible characters dropped, trimmed). */
export function cleanSenderRef(raw: string): string {
  return raw.replace(/\p{C}/gu, "").trim();
}

/** 3..64 characters, as requestTopup checks. */
export function senderRefError(raw: string): string | null {
  const n = cleanSenderRef(raw).length;
  if (n < 3) return "اكتب رقم المرجع أو اسم المحوِّل (3 أحرف على الأقل)";
  if (n > 64) return "رقم المرجع طويل جداً (64 حرفاً كحد أقصى)";
  return null;
}

/** The body the manual top-up sheet posts to /api/wallet/topup/request. */
export function topupRequestBody(methodId: string, amount: number, senderRef: string, idempotencyKey: string) {
  return { amount, methodId, senderRef: cleanSenderRef(senderRef), idempotencyKey };
}

// ============================ the user's own top-up requests ============================

export type UserTopupStatus = { label: string; tone: "amber" | "emerald" | "rose" };

/**
 * The user never sees second-approval internals: pending and awaiting_second are both
 * «قيد المراجعة». Unknown statuses read as under review too.
 */
export function userTopupStatus(status: unknown): UserTopupStatus {
  if (status === "approved") return { label: "تمت الموافقة", tone: "emerald" };
  if (status === "rejected") return { label: "مرفوض", tone: "rose" };
  return { label: "قيد المراجعة", tone: "amber" };
}

export const isOpenTopup = (status: unknown): boolean => status === "pending" || status === "awaiting_second";

/** The rejection reason: `reason` (requestTopup docs) or `reviewNote` (old website docs). */
export function topupRejectReason(d: { status?: unknown; reason?: unknown; reviewNote?: unknown }): string | null {
  if (d.status !== "rejected") return null;
  for (const v of [d.reason, d.reviewNote]) if (typeof v === "string" && v.trim()) return v.trim();
  return null;
}

// ============================ P2P limits (config/wallet.p2p) ============================

export type P2pLimits = { enabled: boolean; maxPerDay: number; maxAmountPerDay: number; maxAmountPerTransfer: number };

/** functions/src/walletCore/config.ts: DEFAULT_WALLET_CONFIG.p2p and WALLET_BOUNDS.p2pAmountMax. */
export const DEFAULT_P2P: P2pLimits = { enabled: true, maxPerDay: 5, maxAmountPerDay: 500, maxAmountPerTransfer: 500 };
const P2P_AMOUNT_MAX = 100_000;

const posNum = (v: unknown, def: number): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : def;

/**
 * The world-readable `config/wallet` doc read like the server (sanitizeWalletConfig): a missing
 * `enabled` is on, any present value other than `true` is off; bad numbers take the defaults;
 * amounts are capped at 100000. A missing doc or `p2p` gives the server defaults.
 */
export function parseP2pLimits(configDoc: unknown): P2pLimits {
  const c = isObj(configDoc) ? configDoc : {};
  const p = isObj(c.p2p) ? c.p2p : {};
  return {
    enabled: p.enabled === undefined ? DEFAULT_P2P.enabled : p.enabled === true,
    maxPerDay: Math.floor(posNum(p.maxPerDay, DEFAULT_P2P.maxPerDay)),
    maxAmountPerDay: Math.min(posNum(p.maxAmountPerDay, DEFAULT_P2P.maxAmountPerDay), P2P_AMOUNT_MAX),
    maxAmountPerTransfer: Math.min(posNum(p.maxAmountPerTransfer, DEFAULT_P2P.maxAmountPerTransfer), P2P_AMOUNT_MAX),
  };
}

export const P2P_OFF = "التحويل متوقف مؤقتاً";
export const DAILY_LIMIT = "تجاوزت الحد اليومي للتحويل";

/** A transfer amount: positive integer, within the per-transfer limit and the balance. */
export function transferAmountError(raw: string, balance: number, limits: P2pLimits): string | null {
  const s = raw.trim();
  if (!/^\d{1,9}$/.test(s) || Number(s) <= 0) return "أدخل مبلغاً صحيحاً بالأرقام";
  const amount = Number(s);
  if (amount > limits.maxAmountPerTransfer) return `الحد الأقصى للتحويل الواحد ${limits.maxAmountPerTransfer} د.ل`;
  if (amount > balance) return "رصيدك غير كافٍ";
  return null;
}

// ============================ callable errors (Arabic) ============================

export const GENERIC_WALLET_ERROR = "تعذّر تنفيذ العملية. حاول مجدداً.";
export const NETWORK_WALLET_ERROR = "تعذّر الاتصال. أعد المحاولة.";
const ARABIC = /[؀-ۿ]/;

/**
 * A callable error (FirebaseError from httpsCallable: code "functions/<status>") as short Arabic,
 * like the app's WalletError.from. The server's own Arabic text is kept where it is safe to show.
 */
export function walletErrorMessage(e: unknown): string {
  const err = isObj(e) ? e : {};
  const code = typeof err.code === "string" ? err.code.replace(/^functions\//, "") : "";
  const msg = typeof err.message === "string" ? err.message.trim() : "";
  const server = (fallback: string) => (ARABIC.test(msg) ? msg : fallback);
  // The server sends details.reason "p2p_off" for the kill switch; the text is a fallback for older servers.
  const details = isObj(err.details) ? err.details : {};
  const p2pOff = details.reason === "p2p_off" || msg.includes("متوقف");
  switch (code) {
    case "resource-exhausted":
      return DAILY_LIMIT;
    case "failed-precondition":
      return p2pOff ? P2P_OFF : server("العملية غير ممكنة الآن.");
    case "invalid-argument":
      return server("بيانات غير صالحة.");
    case "not-found":
      return server("المستلم غير موجود.");
    case "permission-denied":
      return server("غير مسموح بهذه العملية.");
    case "unauthenticated":
      return server("يجب تسجيل الدخول أولاً.");
    case "unavailable":
    case "deadline-exceeded":
      return NETWORK_WALLET_ERROR;
    default:
      return GENERIC_WALLET_ERROR;
  }
}

export const NO_RECIPIENT = "لا يوجد مستخدم بهذا الرقم";
export const SHARED_PHONE = "هذا الرقم مرتبط بأكثر من حساب، تواصل مع الدعم";

/**
 * A findWalletRecipient error (the lookup, not the transfer): its resource-exhausted is the lookup
 * rate limit (the server's own text, not «الحد اليومي للتحويل»); a phone shared by several
 * accounts gets website wording (the server's "use the username" advice has no input here).
 */
export function lookupErrorMessage(e: unknown): string {
  const err = isObj(e) ? e : {};
  const code = typeof err.code === "string" ? err.code.replace(/^functions\//, "") : "";
  const msg = typeof err.message === "string" ? err.message.trim() : "";
  switch (code) {
    case "not-found":
      return NO_RECIPIENT;
    case "failed-precondition":
      return SHARED_PHONE;
    case "resource-exhausted":
      return ARABIC.test(msg) ? msg : "محاولات كثيرة، حاول بعد دقيقة.";
    case "invalid-argument":
      return "رقم هاتف غير صحيح";
    default:
      return walletErrorMessage(e);
  }
}

// ============================ history ============================

/** Old `type` labels (same table as the app's kTxLabels). */
export const TX_TYPE_LABELS: Record<string, string> = {
  credit: "إيداع",
  debit: "خصم",
  reward: "مكافأة",
  purchase: "شراء",
  boost: "تعزيز",
  verification: "اشتراك توثيق",
  featured_listing: "إعلان مميز",
  friday_promo: "ترويج منشور",
  referral_bonus: "مكافأة دعوة",
  admin_adjust: "تعديل إداري",
  refund: "استرداد",
};

/** Ledger `kind` labels (functions/src/walletCore/ledger.ts; same as the app's kTxKindLabels). */
export const TX_KIND_LABELS: Record<string, string> = {
  topup: "شحن رصيد",
  refund: "استرداد",
  transfer_out: "تحويل مُرسَل",
  transfer_in: "تحويل مستلَم",
  hold: "حجز رصيد",
  release: "فكّ حجز رصيد",
  adjust: "تعديل إداري",
  opening_balance: "رصيد افتتاحي",
  promo_purchase: "شراء ترويج",
  referral_reward: "مكافأة دعوة",
  referral: "مكافأة دعوة",
};

/** `kind` first (a purchase is named by its `type`), then the old `type`, else by sign. Never a raw type. */
export function txLabel(kind: string | null, type: string, amount: number): string {
  if (kind === "purchase") return TX_TYPE_LABELS[type] ?? "شراء";
  const byKind = kind ? TX_KIND_LABELS[kind] : undefined;
  if (byKind) return byKind;
  return TX_TYPE_LABELS[type] ?? (amount < 0 ? "خصم" : "إيداع");
}

/** An old transfer entry's reason: «تحويل إلى {uid}» / «تحويل من {uid}» (uid characters only). */
const LEGACY_TRANSFER_REASON = /^تحويل (إلى|من) ([A-Za-z0-9_-]+)$/;

export function legacyTransferCounterpart(reason: unknown): string | null {
  if (typeof reason !== "string") return null;
  return LEGACY_TRANSFER_REASON.exec(reason.trim())?.[2] ?? null;
}

export type TxView = {
  label: string;
  /** The other party of a transfer (never shown; resolved to a public name). */
  counterpartUid: string | null;
  isTransfer: boolean;
  amount: number;
  /** "+20", "−50" (U+2212) or "0": the sign comes from the stored amount. */
  signedAmount: string;
  positive: boolean;
  /** The ledger reason to show under the label; null for transfers (it holds a uid). */
  detail: string | null;
};

/** One walletTransactions doc as the history shows it (R23/R24: a transfer's uid is never shown). */
export function describeTx(d: Record<string, unknown>): TxView {
  const amount = typeof d.amount === "number" && Number.isFinite(d.amount) ? d.amount : Number(d.amount) || 0;
  const meta = isObj(d.meta) ? d.meta : {};
  const fromMeta = typeof meta.counterpartUid === "string" ? meta.counterpartUid.trim() : "";
  const counterpartUid = fromMeta || legacyTransferCounterpart(d.reason);
  const rawKind = typeof d.kind === "string" && d.kind.trim() ? d.kind.trim() : null;
  const isTransfer = !!counterpartUid || rawKind === "transfer_in" || rawKind === "transfer_out";
  // An old transfer entry with no kind is named as a transfer, not «خصم»/«إيداع».
  const kind = rawKind ?? (isTransfer ? (amount < 0 ? "transfer_out" : "transfer_in") : null);
  const type = typeof d.type === "string" ? d.type : "";
  const reason = typeof d.reason === "string" ? d.reason.trim() : "";
  return {
    label: txLabel(kind, type, amount),
    counterpartUid: counterpartUid || null,
    isTransfer,
    amount,
    signedAmount: signedAmount(amount),
    positive: amount > 0,
    detail: isTransfer || !reason ? null : reason,
  };
}

export function signedAmount(amount: number): string {
  const abs = Math.abs(amount).toLocaleString("en-US");
  return amount > 0 ? `+${abs}` : amount < 0 ? `−${abs}` : "0";
}

/** «إلى {name}» / «من {name}»; «مستخدم» when there is no public name. */
export function counterpartText(view: Pick<TxView, "amount">, name: string | null | undefined): string {
  const who = name && name.trim() ? name.trim() : "مستخدم";
  return view.amount < 0 ? `إلى ${who}` : `من ${who}`;
}

/** The public name in a publicProfiles doc: businessName, then displayName, then name. */
export function publicName(profile: unknown): string | null {
  if (!isObj(profile)) return null;
  for (const k of ["businessName", "displayName", "name"]) {
    const v = profile[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}
