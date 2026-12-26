import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";

/**
 * Recharge cards (2026-12-27): one wrapper per function of functions/src/rechargeCards, called from
 * the browser with the signed-in user's Firebase session (same pattern as lib/wallet/user-callables.ts).
 * The first three are for the customer page; the rest need money staff with a recent sign-in.
 */
const MINUTE = 60_000;

/** `timeoutMs`: for functions that may run longer than the SDK's 70 seconds. */
function call<I, O>(name: string, timeoutMs?: number) {
  return async (input: I): Promise<O> => {
    const options = timeoutMs === undefined ? undefined : { timeout: timeoutMs };
    return (await httpsCallable<I, O>(getFunctions(auth.app, "us-central1"), name, options)(input)).data;
  };
}

// ============================ customer ============================

export const rechargeCardsStatus = call<Record<string, never>, { enabled: boolean }>("rechargeCardsStatus");

/** Reserves nothing. A wrong PIN counts toward the lockout. */
export const rechargeCardPreview = call<{ pin: string }, { amount: number; expiresAt: number }>("rechargeCardPreview");

/** Charges the card once. Repeat with the same key while the result is not known. */
export const rechargeCardRedeem = call<
  { pin: string; expectedAmount: number; idempotencyKey: string },
  { ok: true; amount: number; balanceAfter: number; txId: string }
>("rechargeCardRedeem");

// ============================ staff: batches ============================

export type RechargeBatchStatus = "generating" | "generated" | "printed" | "active" | "disabled";

/** A new batch, or `{batchId}` to finish an interrupted one. */
export const rechargeBatchCreate = call<
  { denomination: number; count: number; note?: string; idempotencyKey: string } | { batchId: string },
  { batchId: string; status: RechargeBatchStatus; createdCount: number; count: number }
>("rechargeBatchCreate", 5 * MINUTE);

/** `part` counts from 1. A "back" file holds PINs: whoever takes one can never activate the batch. */
export const rechargeBatchPdf = call<
  { batchId: string; part: number; kind: "front" | "back" | "scratch"; layout: "single" | "a4" },
  { filename: string; base64: string; parts: number }
>("rechargeBatchPdf", 2 * MINUTE);

/** Erases the PINs: the print files cannot be made again. */
export const rechargeBatchConfirmPrinted = call<
  { batchId: string },
  { status: RechargeBatchStatus; pinsErased: boolean }
>("rechargeBatchConfirmPrinted", 5 * MINUTE);

export const rechargeBatchActivate = call<
  { batchId: string },
  { status: RechargeBatchStatus; updated: number }
>("rechargeBatchActivate", 5 * MINUTE);

/** Final. The reason is 3 to 300 characters. */
export const rechargeBatchDisable = call<
  { batchId: string; reason: string },
  { status: RechargeBatchStatus; updated: number }
>("rechargeBatchDisable", 5 * MINUTE);

export const rechargeCardDisable = call<
  { serial: string; reason: string },
  { status: "disabled" }
>("rechargeCardDisable", 5 * MINUTE);

// ============================ staff: lists, totals, export, switch ============================

export type RechargeCardStatus = "inactive" | "unused" | "redeemed" | "disabled" | "expired";

export type RechargeCardFilters = {
  denomination?: number | null;
  status?: RechargeCardStatus | null;
  batchId?: string | null;
};

export type RechargeCardRow = {
  serial: string;
  batchId: string;
  denomination: number;
  status: RechargeCardStatus;
  createdAtMs: number;
  expiresAtMs: number;
  redeemedAtMs: number | null;
  redeemedBy: string | null;
  /** Empty when the card is unused or the user has no name. */
  redeemedByName: string;
  txId: string | null;
  disabledReason: string | null;
};

export type RechargeBatchRow = {
  batchId: string;
  denomination: number;
  count: number;
  createdCount: number;
  value: number;
  status: RechargeBatchStatus;
  note: string;
  createdAtMs: number;
  expiresAtMs: number;
  parts: number;
  downloadedParts: number[];
  pinsErased: boolean;
  createdBy: string;
  /** Whether the caller could activate it now. */
  canActivate: boolean;
  /** False while an activation has not reached every card; null if never activated. */
  cardsActivated: boolean | null;
};

type ListInput =
  | ({ kind: "cards"; serial?: string | null; cursor?: string | null } & RechargeCardFilters)
  | { kind: "batches"; cursor?: string | null };

type ListRow<I extends ListInput> = I extends { kind: "cards" } ? RechargeCardRow : RechargeBatchRow;

/** 50 a page. A full `serial` finds one card. */
export const rechargeCardsList = <I extends ListInput>(
  input: I,
): Promise<{ items: ListRow<I>[]; nextCursor: string | null }> =>
  call<I, { items: ListRow<I>[]; nextCursor: string | null }>("rechargeCardsList")(input);

export type RechargeBucket = Record<"generated" | RechargeCardStatus, { count: number; value: number }>;

/** `byDenomination` is keyed by the value as text: "50", "100"... */
export const rechargeCardsSummary = call<
  Record<string, never>,
  { total: RechargeBucket; byDenomination: Record<string, RechargeBucket> }
>("rechargeCardsSummary");

/** An Excel file of at most 20,000 cards, without PINs. */
export const rechargeCardsExport = call<RechargeCardFilters, { filename: string; base64: string }>(
  "rechargeCardsExport",
  5 * MINUTE,
);

/** super_admin only. */
export const rechargeCardsSetEnabled = call<{ enabled: boolean }, { enabled: boolean }>("rechargeCardsSetEnabled");
