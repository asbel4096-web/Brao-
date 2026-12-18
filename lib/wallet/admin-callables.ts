import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";
import type { AdjustResult, SummaryDays, WalletConfig, WalletSummary } from "@/lib/wallet/admin-finance";

/**
 * Wallet Task 10b (2026-12-18): the financial control center pages call the us-central1 wallet
 * callables from the browser with the signed-in staff member's Firebase session, like the other
 * admin pages that use callables (lib/official/cover.ts). No website route is involved; the
 * callables check the money role, recent sign-in and self-dealing themselves.
 */

function call<I, O>(name: string) {
  return async (input: I): Promise<O> =>
    (await httpsCallable<I, O>(getFunctions(auth.app, "us-central1"), name)(input)).data;
}

export type AlertItem = {
  id: string;
  type: string;
  uid: string;
  createdAtMs: number | null;
  meta: Record<string, string | number | boolean>;
};

export type AdjustRequestItem = {
  id: string;
  uid: string;
  amount: number;
  reason: string;
  firstApproverId: string;
  createdAtMs: number | null;
};

type Page<T> = { items: T[]; nextCursor: string | null };

export const walletAdminSummary = call<{ days: SummaryDays }, WalletSummary>("walletAdminSummary");

export const listOpenAlerts = (cursor?: string) =>
  call<{ kind: "alerts"; cursor?: string }, Page<AlertItem>>("walletAdminList")({ kind: "alerts", ...(cursor ? { cursor } : {}) });

export const listAwaitingAdjusts = (cursor?: string) =>
  call<{ kind: "adjusts"; cursor?: string }, Page<AdjustRequestItem>>("walletAdminList")({ kind: "adjusts", ...(cursor ? { cursor } : {}) });

export const walletCloseAlert = call<{ id: string; note: string }, { ok: true; alreadyClosed: boolean }>("walletCloseAlert");

export const approveTopup = call<{ requestId: string }, { status: "approved" | "awaiting_second"; txId?: string }>("approveTopup");

export const rejectTopup = call<{ requestId: string; reason: string }, { ok: true }>("rejectTopup");

export const walletAdjust = call<
  { uid: string; amount: number; reason: string; idempotencyKey: string },
  AdjustResult
>("walletAdjust");

export const walletAdjustApprove = call<{ requestId: string }, { ok: true; status: "approved"; balanceAfter: number }>("walletAdjustApprove");

export const walletAdjustReject = call<{ requestId: string; reason: string }, { ok: true }>("walletAdjustReject");

export const walletGetConfig = call<Record<string, never>, { config: WalletConfig }>("walletGetConfig");

export const walletSaveConfig = call<
  { config: Omit<WalletConfig, "cards"> },
  { ok: true; config: WalletConfig }
>("walletSaveConfig");
