import "server-only";
import { db } from "@/lib/firebase/admin";
import type { ListingFacts } from "@/types";

/** Read-only view of Bratsho Car's `listings`. This file is the only one that touches that collection. */
const SITE = "https://www.bratshocar.com";

export function listingIdIn(text: string): string | null {
  return /bratshocar\.com\/listings?\/([A-Za-z0-9_-]{6,64})/i.exec(text)?.[1] ?? null;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 160) : null);
const pos = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/** Same meaning as lib/waitlist/availability.ts on the website. */
export function toFacts(id: string, d: Record<string, unknown>): ListingFacts | null {
  const sold = d.sold === true || d.status === "sold";
  // Only what the public can see on the website.
  if (d.status !== "approved" && d.status !== "sold") return null;
  const state = (d.reservation as { state?: unknown } | null | undefined)?.state;
  return {
    id, title: str(d.title) ?? [str(d.brand), str(d.model), pos(d.year)].filter(Boolean).join(" "), make: str(d.brand), model: str(d.model),
    year: pos(d.year), price: pos(d.price), mileage: pos(d.mileage), city: str(d.city), phone: str(d.phone), url: `${SITE}/listings/${id}`,
    availability: sold ? "sold" : state === "active" || state === "awaiting_confirmation" ? "reserved" : "available",
  };
}

export async function getListing(id: string): Promise<ListingFacts | null> {
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null;
  const s = await db().collection("listings").doc(id).get();
  return s.exists ? toFacts(id, s.data()!) : null;
}
