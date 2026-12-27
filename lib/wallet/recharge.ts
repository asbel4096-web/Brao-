/**
 * Recharge by card (2026-12-27): the rules of /wallet/recharge, the same as the app's
 * (lib/features/wallet/recharge_repository.dart and lib/ui2026/wallet/recharge_screen.dart).
 *
 * No Firebase import here: unit-tested with node --test (tsconfig.recharge-unit.json +
 * tests/wallet/recharge.test.cjs). The server (functions/src/rechargeCards) re-checks everything.
 *
 * The PIN lives in the page's memory and in the two calls that need it. Never put it in a URL,
 * storage, a log, an analytics event or an error.
 */
import { attemptKey, keyAfter, newIdempotencyKey, type KeptKey } from "./user-wallet";
import type { RechargeBatchRow, RechargeCardStatus } from "./recharge-callables";

// ============================ PIN ============================

export const PIN_LENGTH = 16;

/** Arabic-Indic (U+0660) and Persian (U+06F0) digits to 0-9. */
export const asciiDigits = (s: string): string =>
  s.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 0xf));

const digitsOf = (s: string): string => asciiDigits(s).replace(/[^0-9]/g, "");

/** The 16 digits of a typed or pasted PIN, or null. Same rules as the server's parsePin. */
export function normalizePin(v: unknown): string | null {
  if (typeof v !== "string") return null;
  // Whitespace, dashes, the minus sign and invisible format characters (zero-width, bidi marks).
  const pin = asciiDigits(v).replace(/[\s\p{Pd}\p{Cf}\u2212]/gu, "");
  return /^[0-9]{16}$/.test(pin) ? pin : null;
}

/** The digits as printed on the card: 4-4-4-4. */
export function formatPinInput(s: string): string {
  return digitsOf(s).replace(/(.{4})(?=.)/g, "$1 ");
}

/**
 * The field after an edit, with the caret beside the same digit. Null when there are more than 16
 * digits: the edit is refused whole, because a cut would make a wrong PIN that counts against the user.
 */
export function editPinInput(raw: string, caret: number): { text: string; caret: number } | null {
  if (digitsOf(raw).length > PIN_LENGTH) return null;
  const before = digitsOf(raw.slice(0, caret)).length;
  return { text: formatPinInput(raw), caret: before === 0 ? 0 : before + Math.floor((before - 1) / 4) };
}

// ============================ errors ============================

/** The server's texts (functions/src/rechargeCards/model.ts ERRORS), used if its own does not arrive. */
const REASON_TEXTS = {
  invalid: "رمز البطاقة غير صحيح",
  used: "هذه البطاقة مستخدمة من قبل",
  used_by_you: "سبق أن شحنت هذه البطاقة، ورصيدها في محفظتك",
  disabled: "هذه البطاقة موقوفة، تواصل مع الدعم",
  expired: "انتهت صلاحية هذه البطاقة",
  locked: "محاولات كثيرة خاطئة، حاول بعد ساعة",
  off: "الشحن بالبطاقات غير متاح حالياً",
  account: "لا يمكن استخدام البطاقات من هذا الحساب",
  own_batch: "لا يمكنك استخدام بطاقة من دفعة عملت عليها",
  amount_changed: "تغيّرت بيانات البطاقة، أعد إدخال الرمز",
  key_reused: "هذا الطلب مستخدم من قبل لبطاقة أخرى، ابدأ طلباً جديداً",
} as const;

export type RechargeReason = keyof typeof REASON_TEXTS;

/** These say what became of the card, so an earlier charge of it is no longer in doubt. */
const SETTLED: ReadonlySet<string> = new Set<RechargeReason>([
  "invalid", "used", "used_by_you", "disabled", "expired", "own_batch", "amount_changed", "key_reused",
]);

/** The card or its PIN is the problem, so the field is marked wrong. */
const ABOUT_CARD: ReadonlySet<string> = new Set<RechargeReason>([
  "invalid", "used", "used_by_you", "disabled", "expired", "own_batch", "amount_changed",
]);

/** Codes sent only before anything is written. Any other code does not prove that nothing was charged. */
const REFUSED: ReadonlySet<string> = new Set([
  "invalid-argument", "unauthenticated", "permission-denied", "not-found", "failed-precondition",
]);

export const RECHARGE_OFF = REASON_TEXTS.off;
export const RECHARGE_GENERAL_ERROR = "تعذّر تنفيذ العملية، حاول مجدداً";
/** The app's text (WalletError.network). */
export const RECHARGE_NETWORK_ERROR = "تعذّر الاتصال. أعد المحاولة.";
/** No answer to the charge: it may have been done, so this never says that it failed. */
export const RECHARGE_UNCONFIRMED = "لم تتأكد نتيجة الشحن بعد. أعد المحاولة، ولن تُحتسب البطاقة مرتين.";
/** Beside another error, or back at the PIN, while an earlier charge is still unconfirmed. */
export const RECHARGE_CHECK_WALLET = "لم تتأكد نتيجة الشحن بعد. راجع رصيدك والسجل قبل إعادة المحاولة.";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const codeOf = (e: unknown): string => (isObj(e) && typeof e.code === "string" ? e.code.replace(/^functions\//, "") : "");
const reasonOf = (e: unknown): unknown => (isObj(e) && isObj(e.details) ? e.details.reason : undefined);

/** No answer came. The Firebase library then gives "internal" as code and message; a server that failed says "INTERNAL". */
const isConnectionError = (e: unknown): boolean =>
  ["unavailable", "deadline-exceeded"].includes(codeOf(e)) || (codeOf(e) === "internal" && (e as { message?: unknown }).message === "internal");

/** A card function's error as safe Arabic. */
export function rechargeErrorText(e: unknown): { reason: RechargeReason | "network" | "unknown"; text: string } {
  const reason = reasonOf(e);
  if (typeof reason !== "string" || !Object.keys(REASON_TEXTS).includes(reason)) {
    return isConnectionError(e)
      ? { reason: "network", text: RECHARGE_NETWORK_ERROR }
      : { reason: "unknown", text: RECHARGE_GENERAL_ERROR };
  }
  const known = reason as RechargeReason;
  const sent = isObj(e) && typeof e.message === "string" ? e.message.trim() : "";
  return { reason: known, text: /[\u0600-\u06ff]/.test(sent) ? sent : REASON_TEXTS[known] };
}

/** True when the server answered with a refusal: this call changed nothing. It gives a reason only then. */
export function isRefusal(e: unknown): boolean {
  if (typeof reasonOf(e) === "string") return true;
  return REFUSED.has(codeOf(e));
}

// ============================ on or off ============================

export type RechargeStatus = "on" | "off" | "unknown";

/** Whether card entry is on. An error or an answer slower than `timeoutMs` is "unknown". Never throws. */
export async function rechargeStatus(call: () => Promise<unknown>, timeoutMs = 10_000): Promise<RechargeStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = await Promise.race([
      call(),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); }),
    ]);
    const enabled = isObj(answer) ? answer.enabled : undefined;
    return enabled === true ? "on" : enabled === false ? "off" : "unknown";
  } catch {
    return "unknown";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * What /wallet/recharge shows. The switches count only until the form is shown: turning one off later
 * must not remove a charge in progress, an unconfirmed note or a success. "unknown" shows the form
 * too: the server checks the switch again.
 */
export function rechargePageView(v: {
  formShown: boolean;
  signedIn: boolean;
  walletEnabled: boolean;
  status: RechargeStatus | null;
}): "form" | "loading" | "wallet-off" | "off" {
  if (v.formShown && v.signedIn) return "form";
  if (!v.walletEnabled) return "wallet-off";
  if (v.status === null || !v.signedIn) return "loading";
  return v.status === "off" ? "off" : "form";
}

// ============================ the page: PIN, amount, success ============================

export interface RechargeState {
  step: "pin" | "confirm" | "done";
  /** The field's text (4-4-4-4). Empty after success. */
  pin: string;
  busy: boolean;
  /** `checkWallet`: also show RECHARGE_CHECK_WALLET. */
  error: { text: string | null; checkWallet: boolean } | null;
  /** The error is about the card or its PIN, not the account, the switch or the connection. */
  pinInvalid: boolean;
  /** A charge was sent and its result is not known. */
  unconfirmed: boolean;
  /** From the preview, then from the charge's answer. */
  amount: number;
  /** The new balance, from the charge's answer. */
  balance: number;
}

const START: RechargeState = {
  step: "pin", pin: "", busy: false, error: null, pinInvalid: false, unconfirmed: false, amount: 0, balance: 0,
};

export interface RechargeDeps {
  preview(input: { pin: string }): Promise<unknown>;
  redeem(input: { pin: string; expectedAmount: number; idempotencyKey: string }): Promise<unknown>;
  /** The balance and history may have changed. */
  onBalanceChanged(): void;
  mint?: () => string;
}

const amountOf = (answer: unknown): number | null =>
  isObj(answer) && typeof answer.amount === "number" && Number.isSafeInteger(answer.amount) && answer.amount > 0
    ? answer.amount
    : null;

export function createRechargeFlow({ preview, redeem, onBalanceChanged, mint = newIdempotencyKey }: RechargeDeps) {
  let state = START;
  /** One key per PIN attempt. In memory only: its signature is the PIN. */
  let kept: KeptKey | null = null;
  const listeners = new Set<() => void>();

  const set = (change: Partial<RechargeState>) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };
  const unconfirmedNote = { text: RECHARGE_UNCONFIRMED, checkWallet: false };

  /** Shows a refusal. One that settles the card ends the attempt; any other leaves a charge in doubt as it was. */
  function refuse(e: unknown) {
    const { reason, text } = rechargeErrorText(e);
    const settled = SETTLED.has(reason);
    if (settled) kept = null;
    const unconfirmed = state.unconfirmed && !settled;
    set({
      busy: false,
      // While in doubt, stay beside «إعادة المحاولة»: it repeats the same charge.
      step: unconfirmed ? state.step : "pin",
      unconfirmed,
      error: { text, checkWallet: unconfirmed },
      pinInvalid: ABOUT_CARD.has(reason),
      ...(reason === "amount_changed" ? { pin: "" } : {}),
    });
    if (reason === "used_by_you") onBalanceChanged();
  }

  /** The typed text and its caret. Returns the caret's new place, or null if the edit was refused. */
  function edit(raw: string, caret = raw.length): number | null {
    if (state.busy || state.step !== "pin") return null;
    const next = editPinInput(raw, caret);
    if (!next) return null;
    if (next.text !== state.pin) {
      kept = keyAfter(kept, "edit");
      set({ pin: next.text, unconfirmed: false, error: null, pinInvalid: false });
    }
    return next.caret;
  }

  async function submitPin(): Promise<void> {
    const pin = normalizePin(state.pin);
    if (!pin || state.busy || state.step !== "pin") return;
    set({ busy: true, error: null, pinInvalid: false });
    try {
      const amount = amountOf(await preview({ pin }));
      if (amount === null) throw new Error("bad preview answer");
      set({ busy: false, step: "confirm", amount, error: state.unconfirmed ? unconfirmedNote : null });
    } catch (e) {
      refuse(e);
    }
  }

  async function confirm(): Promise<void> {
    const pin = normalizePin(state.pin);
    if (!pin || state.busy || state.step !== "confirm") return;
    kept = attemptKey(kept, pin, mint);
    set({ busy: true, error: null });
    let answer: unknown;
    try {
      answer = await redeem({ pin, expectedAmount: state.amount, idempotencyKey: kept.key });
    } catch (e) {
      if (isRefusal(e)) return refuse(e);
    }
    const amount = amountOf(answer);
    const balance = isObj(answer) && answer.ok === true ? answer.balanceAfter : null;
    if (amount === null || typeof balance !== "number") {
      return set({ busy: false, unconfirmed: true, error: unconfirmedNote });
    }
    kept = keyAfter(kept, "success");
    set({ ...START, step: "done", amount, balance });
    onBalanceChanged();
  }

  function backToPin() {
    if (state.busy || state.step !== "confirm") return;
    set({ step: "pin", error: state.unconfirmed ? { text: null, checkWallet: true } : null });
  }

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    edit,
    submitPin,
    confirm,
    backToPin,
  };
}

// ============================ staff dashboard ============================
// Shared with lib/wallet/recharge-admin.ts, which holds the rest of its rules.

const CARD_STATUS_LABELS: Record<RechargeCardStatus, string> = {
  inactive: "غير مفعّلة",
  unused: "غير مستخدمة",
  redeemed: "مستخدمة",
  disabled: "موقوفة",
  expired: "منتهية",
};

export const statusLabel = (status: RechargeCardStatus): string => CARD_STATUS_LABELS[status];

export type BatchAction = "resume" | "print" | "confirm" | "activate" | "disable";

/** What can be done with a batch now. */
export function batchActions(row: RechargeBatchRow): BatchAction[] {
  const actions: BatchAction[] = [];
  if (row.status === "generating") actions.push("resume");
  if (row.status === "generated") actions.push("print");
  // The server marks the parts whose back file was taken. A printed batch with PINs left is confirmed again.
  const allDownloaded = new Set(row.downloadedParts).size === row.parts;
  if ((row.status === "generated" && allDownloaded) || (row.status === "printed" && !row.pinsErased)) actions.push("confirm");
  if (row.canActivate) actions.push("activate");
  // Also for a disabled batch: an interrupted disable leaves cards shown as unused.
  actions.push("disable");
  return actions;
}

export function base64ToBlob(b64: string, mime: string): Blob {
  return new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: mime });
}
