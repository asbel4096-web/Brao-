/** Reads and calls of paid services, auctions and offers. Everything is written by functions/src/electronics. */
import { collection, doc, getDoc, getDocFromServer, onSnapshot, orderBy, query, where, type Unsubscribe } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { call, pageOf, watch, type Cursor, type Page } from "./client";
import {
  offerId, parseAuction, parseOffer, parsePriceStats, parseSubscription, priceKey, pricesOf,
  type Auction, type Category, type Doc, type Offer, type Priced, type PriceStats, type Subscription,
} from "./core";
import type { PurchaseService } from "./deals";

const text = (v: unknown) => (typeof v === "string" ? v : "");
const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const millis = (v: unknown): number | null => (v as { toMillis?: () => number } | null)?.toMillis?.() ?? null;

/* ------------------------------ prices and plans ------------------------------ */
export interface PriceList { prices: Record<Priced, number>; auctions: boolean }
/** From the server: the price shown is the price charged. */
export async function readPrices(): Promise<PriceList> {
  const d = (await getDocFromServer(doc(db, "config", "electronics"))).data();
  return { prices: pricesOf(d), auctions: d?.auctions === true };
}
export const watchSubscription = (uid: string, cb: (s: Subscription | null) => void, onErr: () => void) =>
  watch<Subscription | null>(doc(db, "electronicsSubscriptions", uid), (_, d) => parseSubscription(d), cb, onErr);

export interface Bought { balanceAfter: number; until: number | null }
/** Through the website's server, like every charge. The message of a refusal is the server's own. */
export async function purchase(service: PurchaseService, data: Doc, idempotencyKey: string): Promise<{ ok: true; bought: Bought } | { ok: false; message: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) return { ok: false, message: "سجّل الدخول من جديد" };
  const res = await fetch("/api/electronics/purchase", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ service, ...data, idempotencyKey }),
  });
  const r = await res.json().catch(() => null);
  if (!res.ok || !r?.ok) return { ok: false, message: text(r?.error) || "تعذّر إتمام الشراء. حاول مجدداً." };
  return { ok: true, bought: { balanceAfter: number(r.balanceAfter) ?? 0, until: number(r.until) } };
}

/* ------------------------------ auctions ------------------------------ */
export const watchAuction = (id: string, cb: (a: Auction | null) => void, onErr: () => void) => watch(doc(db, "electronicsAuctions", id), parseAuction, cb, onErr);

/** What this account did in an auction: its number there, its highest bid, and whether it won. */
export interface MyBid { auctionId: string; listingId: string; title: string; n: number; amount: number; won: boolean; chatId: string | null; at: number | null }
const bidOf = (d: Doc): MyBid => ({
  auctionId: text(d.auctionId), listingId: text(d.listingId), title: text(d.title), n: number(d.n) ?? 0, amount: number(d.amount) ?? 0,
  won: d.won === true, chatId: text(d.chatId) || null, at: millis(d.at),
});
const bidders = () => collection(db, "electronicsBidders");
export const watchMyBids = (uid: string, listingId: string, cb: (b: MyBid[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(query(bidders(), where("uid", "==", uid), where("listingId", "==", listingId)), (s) => cb(s.docs.map((d) => bidOf(d.data()))), onErr);
export const fetchMyBids = (uid: string, cursor: Cursor): Promise<Page<MyBid>> =>
  pageOf(query(bidders(), where("uid", "==", uid), orderBy("at", "desc")), cursor, (d) => bidOf(d.data()));

export async function bid(auctionId: string, amount: number): Promise<void> {
  await call("bidOnElectronicsAuction", { auctionId, amount });
}
export const cancelAuction = (auctionId: string) => call("cancelElectronicsAuction", { auctionId });
export const reportWinner = (auctionId: string, note: string) => call("reportElectronicsWinner", { auctionId, note });

/** An auction that ended, as its seller and staff see it. */
export interface Result {
  id: string; listingId: string; sellerId: string; title: string; winnerId: string | null; amount: number | null; chatId: string | null; endedAt: number | null;
  report: { status: string; note: string; at: number | null } | null;
}
export const resultOf = (id: string, d: Doc): Result => {
  const r = typeof d.report === "object" && d.report !== null ? (d.report as Doc) : null;
  return {
    id, listingId: text(d.listingId), sellerId: text(d.sellerId), title: text(d.title), winnerId: text(d.winnerId) || null, amount: number(d.amount),
    chatId: text(d.chatId) || null, endedAt: millis(d.endedAt), report: r && { status: text(r.status), note: text(r.note), at: millis(r.at) },
  };
};
export const results = () => collection(db, "electronicsAuctionResults");
/** The last one of a listing. */
export const watchLastResult = (sellerId: string, listingId: string, cb: (r: Result | null) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(query(results(), where("sellerId", "==", sellerId), where("listingId", "==", listingId), where("ended", "==", true)), (s) =>
    cb(s.docs.map((d) => resultOf(d.id, d.data())).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))[0] ?? null), onErr);

/* ------------------------------ offers ------------------------------ */
const offers = () => collection(db, "electronicsOffers");
const newest = (all: { o: Offer; at: number }[]) => all.sort((a, b) => b.at - a.at).map((x) => x.o);
export const watchOffer = (id: string, cb: (o: Offer | null) => void, onErr: () => void) => watch(doc(offers(), id), parseOffer, cb, onErr);
export const watchMyOffer = (uid: string, listingId: string, cb: (o: Offer | null) => void, onErr: () => void) => watchOffer(offerId(listingId, uid), cb, onErr);
export const watchOffersOn = (sellerId: string, listingId: string, cb: (o: Offer[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(query(offers(), where("sellerId", "==", sellerId), where("listingId", "==", listingId)), (s) =>
    cb(newest(s.docs.map((d) => ({ o: parseOffer(d.id, d.data()), at: millis(d.data().updatedAt) ?? Date.now() })))), onErr);
/** Every offer this account made or got. */
export const watchOffersOf = (uid: string, side: "buyerId" | "sellerId", cb: (o: Offer[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(query(offers(), where(side, "==", uid)), (s) =>
    cb(newest(s.docs.map((d) => ({ o: parseOffer(d.id, d.data()), at: millis(d.data().updatedAt) ?? Date.now() })))), onErr);

export const makeOffer = (listingId: string, amount: number) => call("electronicsOffer", { action: "make", listingId, amount });
/** `o`: as it was on the screen. If it changed meanwhile, the server refuses. */
export const answerOffer = (o: Offer, action: string, amount?: number) =>
  call("electronicsOffer", { action, offerId: o.id, rev: o.rev, ...(amount === undefined ? {} : { amount }) });

/* ------------------------------ asked prices ------------------------------ */
/** Null when too few similar products are listed, or when it cannot be compared. */
export async function readPriceStats(category: Category | null, item: Doc): Promise<PriceStats | null> {
  const key = priceKey(category, item);
  return key ? parsePriceStats((await getDoc(doc(db, "electronicsPriceStats", encodeURIComponent(key)))).data()) : null;
}
