import { getFunctions, httpsCallable } from "firebase/functions";
import { auth } from "@/lib/firebase";

/** F01 — reservation + waitlist callables (us-central1; same pattern as lib/wallet/user-callables.ts). */
function call<I, O>(name: string) {
  return async (input: I): Promise<O> =>
    (await httpsCallable<I, O>(getFunctions(auth.app, "us-central1"), name)(input)).data;
}

export const listingReserve = call<{ listingId: string; hours: number }, { ok: true; cycleId: string }>("listingReserve");
export const listingReservationEnd = call<
  { listingId: string; outcome: "available" | "sold" | "extend"; hours?: number },
  { ok: true; notified: number }
>("listingReservationEnd");
export const listingWaitlistJoin = call<{ listingId: string }, { ok: true; result: "joined" | "already" }>("listingWaitlistJoin");
export const listingWaitlistLeave = call<{ listingId: string }, { ok: true; left: boolean }>("listingWaitlistLeave");

/** The server's Arabic message, or a generic one. */
export function callableMessage(e: unknown): string {
  const m = (e as { message?: unknown })?.message;
  return typeof m === "string" && m && !m.startsWith("internal") ? m : "تعذّر تنفيذ الطلب، حاول مرة أخرى";
}
