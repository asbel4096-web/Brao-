import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";

/**
 * Wallet Task 12 (2026-12-18): the user's wallet sheets call these us-central1 callables from the
 * browser with the signed-in user's Firebase session (same pattern as lib/wallet/admin-callables.ts,
 * R57). Top-up requests and service purchases still go through the website routes.
 */
function call<I, O>(name: string) {
  return async (input: I): Promise<O> =>
    (await httpsCallable<I, O>(getFunctions(auth.app, "us-central1"), name)(input)).data;
}

/** Raw response; read it with parseTopupOptions (lib/wallet/user-wallet.ts). */
export const walletGetTopupMethods = call<Record<string, never>, unknown>("walletGetTopupMethods");

export type WalletRecipientCard = {
  uid: string;
  name: string | null;
  username: string | null;
  photo: string | null;
  maskedPhone: string | null;
};

/** Phone variants from recipientPhoneVariants (lib/wallet/transfer.ts). */
export const findWalletRecipient = call<{ phones: string[] }, WalletRecipientCard>("findWalletRecipient");

export const transferBalance = call<
  { toUid: string; amount: number; note?: string; idempotencyKey: string },
  { ok: true; txId: string; transferId: string }
>("transferBalance");
