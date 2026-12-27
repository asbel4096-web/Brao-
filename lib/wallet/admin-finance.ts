/**
 * Wallet Task 10b (2026-12-18): pure helpers of the financial control center pages
 * (/admin/wallet, /admin/wallet/[uid], /admin/topup-requests, /admin/wallet-settings).
 *
 * No Firebase import here, so the rules can be unit-tested with node --test
 * (tsconfig.wallet-admin-unit.json + tests/wallet/admin-finance.test.cjs). They mirror the app panel
 * (lib/ui2026/admin/finance) and the callables in functions/src/walletAdmin.ts and wallet.ts; the
 * server re-checks everything, these only keep the screens honest.
 */

// ============================ role gate ============================

export type FinanceRole = "super_admin" | "admin";

type ProfileLike = {
  isAdmin?: unknown;
  role?: unknown;
  banned?: unknown;
  disabled?: unknown;
  deleted?: unknown;
} | null | undefined;

/**
 * Money staff with an explicit role (same rule as the app's financeRoleProvider): isAdmin, not
 * banned/disabled/deleted, and a stored role of exactly "super_admin" or "admin" — the same exact
 * match as the Firestore rules (staffRoleIn), so a page never opens for someone whose direct reads
 * the rules would deny. A legacy isAdmin account with no role, a variant spelling (" Admin ",
 * "superadmin") or any other staff role is not money staff on these pages.
 */
export function financeRole(profile: ProfileLike): FinanceRole | null {
  if (!profile || profile.isAdmin !== true) return null;
  if (profile.banned === true || profile.disabled === true || profile.deleted === true) return null;
  if (profile.role === "super_admin") return "super_admin";
  if (profile.role === "admin") return "admin";
  return null;
}

export const canManageMoney = (profile: ProfileLike): boolean => financeRole(profile) !== null;
export const canEditWalletConfig = (profile: ProfileLike): boolean => financeRole(profile) === "super_admin";

export const MONEY_STAFF_ONLY = "لطاقم المال فقط";
export const SUPER_ADMIN_ONLY = "للمدير العام فقط";

// ============================ idempotency key (manual adjust) ============================

/** The key kept for a retry, tied to the inputs it was minted for. */
export type KeptKey = { sig: string; key: string };

/** 32 hex characters (fits the server key format [A-Za-z0-9_-]{8,80}). */
export function newIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The inputs of one adjust attempt; JSON keeps the fields apart. */
export function adjustSignature(uid: string, amount: number, reason: string): string {
  return JSON.stringify([uid, amount, reason]);
}

/**
 * The key for this submit: the kept one while the inputs are unchanged after a failure (a commit
 * whose reply was lost is not posted twice), else a new one.
 */
export function adjustAttemptKey(kept: KeptKey | null, sig: string, mint: () => string = newIdempotencyKey): KeptKey {
  if (kept && kept.sig === sig) return kept;
  return { sig, key: mint() };
}

/** After the call: kept on failure, cleared on success and on any edit of the inputs. */
export function adjustKeyAfter(kept: KeptKey | null, event: "success" | "failure" | "edit"): KeptKey | null {
  return event === "failure" ? kept : null;
}

// ============================ amounts and texts ============================

/** The server's per-operation cap (walletAdjust MAX_ADJUST). */
export const MAX_ADJUST = 100_000;

/** A positive integer 1..100000 typed in ASCII digits, else null (no decimals, exponents or signs). */
export function parseAdjustAmount(raw: string): number | null {
  const s = raw.trim();
  if (!/^\d{1,6}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAX_ADJUST ? n : null;
}

const textLen = (s: string): number => s.trim().length;

/** Adjust / reject reason: 3..300 characters after trimming. */
export function reasonError(s: string): string | null {
  if (textLen(s) < 3) return "اكتب سبباً (3 أحرف على الأقل)";
  if (textLen(s) > 300) return "السبب طويل جداً (300 حرف كحد أقصى)";
  return null;
}

/** walletCloseAlert note: 3..300 characters. */
export function closeNoteError(s: string): string | null {
  const n = textLen(s);
  return n < 3 || n > 300 ? "اكتب ملاحظة الإغلاق (3 إلى 300 حرف)" : null;
}

// ============================ errors ============================

export const RECENT_LOGIN_MESSAGE = "لأمانك، سجّل الدخول من جديد ثم أعد المحاولة";
export const GENERIC_ERROR = "تعذّر تنفيذ الطلب. حاول مجدداً.";
export const NETWORK_ERROR = "تحقّق من الاتصال بالإنترنت ثم أعد المحاولة.";

export type FinanceError = { message: string; needsRecentLogin: boolean };

const ARABIC = /[؀-ۿ]/;

/**
 * A callable error (firebase/functions: code "functions/<code>", message = the server's text) as
 * an Arabic message. requireRecentLogin answers unauthenticated «أعد تسجيل الدخول…»; that one asks
 * the staff member to sign in again.
 */
export function financeErrorOf(e: unknown): FinanceError {
  const code = String((e as { code?: unknown } | null | undefined)?.code ?? "");
  const message = String((e as { message?: unknown } | null | undefined)?.message ?? "");
  if (code.endsWith("unauthenticated") && message.includes("أعد تسجيل الدخول")) {
    return { message: RECENT_LOGIN_MESSAGE, needsRecentLogin: true };
  }
  if (/unavailable|deadline-exceeded/.test(code) && !ARABIC.test(message)) return { message: NETWORK_ERROR, needsRecentLogin: false };
  if (code.startsWith("functions/") && ARABIC.test(message)) return { message, needsRecentLogin: false };
  return { message: GENERIC_ERROR, needsRecentLogin: false };
}

// ============================ top-up rows ============================

/** topupRequests doc as stored: new fields (Task 5) and the old website fields. */
export type TopupDoc = {
  id: string;
  userId: string;
  amount: number;
  status: string;
  userName?: string;
  userEmail?: string;
  // new (requestTopup)
  methodId?: string;
  methodLabel?: string;
  senderRef?: string;
  firstApproverId?: string;
  approveNote?: string;
  reason?: string;
  // old website docs
  paymentMethod?: string;
  paymentMethodLabel?: string;
  contactNumber?: string;
  note?: string;
  reviewedByEmail?: string;
  reviewNote?: string;
  createdAt?: { toMillis?: () => number } | null;
};

export const TOPUP_STATUS_LABELS: Record<string, string> = {
  pending: "قيد المراجعة",
  awaiting_second: "بانتظار موافقة ثانية",
  approved: "تمت الموافقة",
  rejected: "مرفوض",
};

export type TopupRow = {
  id: string;
  userId: string;
  amount: number;
  status: string;
  statusLabel: string;
  awaitingSecond: boolean;
  methodLabel: string;
  senderRef: string | null;
  contactNumber: string | null;
  note: string | null;
  reviewedByEmail: string | null;
  reviewNote: string | null;
  canApprove: boolean;
  canReject: boolean;
  approveLabel: string;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * What a top-up card shows. New docs: methodLabel + senderRef (their `note` mirrors senderRef for
 * old apps and is not repeated). Old docs: paymentMethodLabel, contactNumber, note, reviewer.
 * awaiting_second shows the badge; the first approver gets no second approve button (the server
 * refuses it anyway). No balance is ever part of a row.
 */
export function topupRow(d: TopupDoc, myUid: string | null | undefined): TopupRow {
  const open = d.status === "pending" || d.status === "awaiting_second";
  const awaitingSecond = d.status === "awaiting_second";
  const senderRef = str(d.senderRef);
  const note = str(d.note);
  const iAmFirst = awaitingSecond && !!myUid && d.firstApproverId === myUid;
  return {
    id: d.id,
    userId: d.userId,
    amount: d.amount,
    status: d.status,
    statusLabel: TOPUP_STATUS_LABELS[d.status] ?? d.status,
    awaitingSecond,
    methodLabel: str(d.methodLabel) ?? str(d.paymentMethodLabel) ?? str(d.methodId) ?? str(d.paymentMethod) ?? "—",
    senderRef,
    contactNumber: str(d.contactNumber),
    note: note && note !== senderRef ? note : null,
    reviewedByEmail: str(d.reviewedByEmail),
    reviewNote: str(d.reviewNote) ?? str(d.approveNote) ?? str(d.reason),
    canApprove: open && !iAmFirst,
    canReject: open,
    approveLabel: awaitingSecond ? "موافقة ثانية" : "موافقة",
  };
}

export function sortTopupsNewestFirst<T extends { createdAt?: { toMillis?: () => number } | null }>(list: T[]): T[] {
  const ms = (r: T) => (typeof r.createdAt?.toMillis === "function" ? r.createdAt.toMillis() : 0);
  return [...list].sort((a, b) => ms(b) - ms(a));
}

/** approveTopup's answer as a toast. Never a balance (R43). */
export function approveMessage(res: { status?: string }): string {
  return res.status === "awaiting_second"
    ? "بانتظار موافقة ثانية"
    : "تمت الموافقة وأُضيف المبلغ إلى رصيد المستخدم";
}

export type AdjustResult =
  | { ok: true; status: "posted"; txId: string; balanceBefore: number; balanceAfter: number }
  | { ok: true; status: "awaiting_second"; requestId: string };

export function adjustMessage(res: AdjustResult): string {
  return res.status === "awaiting_second"
    ? "بانتظار موافقة ثانية"
    : `تم التعديل. الرصيد الجديد: ${res.balanceAfter} د.ل`;
}

// ============================ summary ============================

export const SUMMARY_DAYS = [1, 7, 30] as const;
export type SummaryDays = (typeof SUMMARY_DAYS)[number];

export type WalletSummary = {
  totalBalances: number;
  totalHeld: number;
  topups: { approvedSum: number; approvedCount: number; pendingCount: number; awaitingSecond: number };
  purchases: { sum: number; byService: Record<string, number> };
  transfers: { sum: number; count: number };
  openAlerts: number;
  reconcile: { lastRunAt: number | null; mismatches: number | null };
};

export const ALERT_TYPE_LABELS: Record<string, string> = {
  p2p_fan_out: "تحويلات لعدد كبير من المستلمين",
  p2p_round_trip: "تحويل ذهاباً وإياباً",
  reconcile_mismatch: "عدم تطابق الرصيد مع السجل",
  large_adjust: "تعديل رصيد كبير",
  recharge_pin_lockout: "محاولات رموز بطاقات خاطئة",
};

export const SERVICE_LABELS: Record<string, string> = {
  boost: "رفع الإعلان",
  featured_listing: "إعلان مميز",
  verification: "التوثيق",
  friday_promo: "ترويج المجتمع",
};

// ============================ config (mirror of walletAdmin.applyConfigPatch) ============================

export type TopupMethod = { id: string; label: string; account: string; instructions: string; enabled: boolean };

export type WalletConfig = {
  topupMethods: TopupMethod[];
  minTopup: number;
  maxTopup: number;
  secondApprovalAt: number;
  recentLoginSec: number;
  p2p: { enabled: boolean; maxPerDay: number; maxAmountPerDay: number; maxAmountPerTransfer: number };
  cards: { enabled: false };
};

export const CONFIG_BOUNDS = {
  maxMethods: 20,
  recentLoginSecMin: 60,
  recentLoginSecMax: 3600,
  p2pMaxPerDay: 50,
  p2pAmountMax: 100_000,
} as const;

const METHOD_ID_RE = /^[a-z0-9_]{2,30}$/;
const posInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const lenIn = (v: unknown, min: number, max: number): boolean =>
  typeof v === "string" && v.trim().length >= min && v.trim().length <= max;

export type ConfigError = { field: string; message: string };

/** The first field the server would refuse, with an Arabic message; null when the draft is valid. */
export function configError(c: WalletConfig): ConfigError | null {
  const err = (field: string, message: string): ConfigError => ({ field, message });
  if (!Array.isArray(c.topupMethods) || c.topupMethods.length > CONFIG_BOUNDS.maxMethods) {
    return err("topupMethods", `الحد الأقصى ${CONFIG_BOUNDS.maxMethods} طريقة شحن`);
  }
  const seen = new Set<string>();
  for (let i = 0; i < c.topupMethods.length; i++) {
    const m = c.topupMethods[i];
    const f = `topupMethods[${i}]`;
    const n = i + 1;
    if (typeof m.id !== "string" || !METHOD_ID_RE.test(m.id) || seen.has(m.id)) {
      return err(`${f}.id`, `الطريقة ${n}: المعرّف من 2 إلى 30 حرفاً لاتينياً صغيراً أو رقماً أو _ وغير مكرر`);
    }
    seen.add(m.id);
    if (!lenIn(m.label, 2, 40)) return err(`${f}.label`, `الطريقة ${n}: الاسم من 2 إلى 40 حرفاً`);
    if (!lenIn(m.account, 2, 80)) return err(`${f}.account`, `الطريقة ${n}: الحساب من 2 إلى 80 حرفاً`);
    if (!lenIn(m.instructions ?? "", 0, 500)) return err(`${f}.instructions`, `الطريقة ${n}: التعليمات 500 حرف كحد أقصى`);
  }
  const ints: [keyof WalletConfig, string][] = [
    ["minTopup", "أقل مبلغ شحن"],
    ["maxTopup", "أعلى مبلغ شحن"],
    ["secondApprovalAt", "حد الموافقة الثانية"],
    ["recentLoginSec", "مدة تسجيل الدخول الحديث"],
  ];
  for (const [k, label] of ints) {
    if (!posInt(c[k])) return err(k, `${label}: عدد صحيح أكبر من صفر`);
  }
  if (c.minTopup > c.maxTopup) return err("minTopup", "أقل مبلغ شحن لا يتجاوز أعلى مبلغ");
  if (c.secondApprovalAt > c.maxTopup) return err("secondApprovalAt", "حد الموافقة الثانية لا يتجاوز أعلى مبلغ شحن");
  if (c.recentLoginSec < CONFIG_BOUNDS.recentLoginSecMin || c.recentLoginSec > CONFIG_BOUNDS.recentLoginSecMax) {
    return err("recentLoginSec", "مدة تسجيل الدخول الحديث بين 60 و3600 ثانية");
  }
  if (!posInt(c.p2p.maxPerDay) || c.p2p.maxPerDay > CONFIG_BOUNDS.p2pMaxPerDay) {
    return err("p2p.maxPerDay", "عدد التحويلات اليومي بين 1 و50");
  }
  for (const k of ["maxAmountPerDay", "maxAmountPerTransfer"] as const) {
    if (!posInt(c.p2p[k]) || c.p2p[k] > CONFIG_BOUNDS.p2pAmountMax) {
      return err(`p2p.${k}`, `${k === "maxAmountPerDay" ? "حد التحويل اليومي" : "حد التحويل الواحد"}: بين 1 و100000`);
    }
  }
  return null;
}

/** The walletSaveConfig `config` patch: the editable fields, trimmed. Cards are never sent (Q3). */
export function configPatch(c: WalletConfig): Omit<WalletConfig, "cards"> {
  return {
    topupMethods: c.topupMethods.map((m) => ({
      id: m.id.trim(),
      label: m.label.trim(),
      account: m.account.trim(),
      instructions: (m.instructions ?? "").trim(),
      enabled: m.enabled === true,
    })),
    minTopup: c.minTopup,
    maxTopup: c.maxTopup,
    secondApprovalAt: c.secondApprovalAt,
    recentLoginSec: c.recentLoginSec,
    p2p: {
      enabled: c.p2p.enabled === true,
      maxPerDay: c.p2p.maxPerDay,
      maxAmountPerDay: c.p2p.maxAmountPerDay,
      maxAmountPerTransfer: c.p2p.maxAmountPerTransfer,
    },
  };
}
