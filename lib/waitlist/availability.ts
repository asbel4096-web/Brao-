/**
 * F01 — listing reservation + waitlist (shared rule; pure, runs in node:test).
 * Same rule as the server (functions/src/waitlist/core.ts) and the app (listing_reservation.dart),
 * tested against contracts/bratsho_contracts.json → cases.availability.
 *
 * Owner decisions (2026-12-20): the seller reserves for 24 h / 48 h / 72 h / 7 days; when the timer
 * ends the listing stays «محجوز» (awaiting the seller's confirmation) — it is never treated as
 * available by the timer alone; when it is available again every waiter is notified at once.
 */

export const LISTING_AVAILABILITY = ["available", "reserved", "waitlist_active", "sold"] as const;
export type ListingAvailability = (typeof LISTING_AVAILABILITY)[number];

export const RESERVATION_HOURS = [24, 48, 72, 168] as const;
export const RESERVATION_OPEN_STATES: readonly string[] = ["active", "awaiting_confirmation"];

export interface ListingReservation {
  state?: string;
  cycleId?: string;
  hours?: number;
  since?: unknown;
  until?: unknown;
  waitlistCount?: number;
}

export interface AvailabilityInput {
  status?: string | null;
  sold?: boolean | null;
  reservation?: ListingReservation | null;
}

export function isReservationOpen(l: AvailabilityInput | null | undefined): boolean {
  const s = l?.reservation?.state;
  return typeof s === "string" && RESERVATION_OPEN_STATES.includes(s);
}

export function availabilityOf(l: AvailabilityInput | null | undefined): ListingAvailability {
  if (!l) return "available";
  if (l.sold === true || l.status === "sold") return "sold";
  if (isReservationOpen(l)) return Number(l.reservation?.waitlistCount ?? 0) > 0 ? "waitlist_active" : "reserved";
  return "available";
}

export function isReserved(l: AvailabilityInput | null | undefined): boolean {
  const a = availabilityOf(l);
  return a === "reserved" || a === "waitlist_active";
}

export function reservationDurationLabel(h: number): string {
  return h === 168 ? "7 أيام" : `${h} ساعة`;
}
