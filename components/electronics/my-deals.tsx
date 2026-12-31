"use client";

/** The offers and bids of the signed-in account. */
import { useState } from "react";
import Link from "next/link";
import { Gavel, HandCoins, Trophy } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useBlocked, useFeed, useRead, useWatch } from "@/hooks/electronics/use-electronics";
import { readListing } from "@/lib/electronics/client";
import type { Offer } from "@/lib/electronics/core";
import { fetchMyBids, watchAuction, watchMyBids, watchOffersOf, type MyBid } from "@/lib/electronics/deals-client";
import type { Auction } from "@/lib/electronics/core";
import { listingPath } from "@/lib/electronics/text";
import { formatPrice } from "@/lib/utils";
import { chatPath } from "./auction";
import { Countdown } from "./card";
import { OfferButtons, OfferState } from "./offers";
import { Chips, FeedGrid, LOAD_FAILED, Loading, Message, Retry, SectionHead } from "./ui";

const TABS = { sent: "عروض قدّمتها", got: "عروض وصلتني", bids: "مزايداتي" };
const STEP = 20;

export function MyDeals() {
  const { user } = useAuth();
  const [tab, setTab] = useState<string>("sent");
  return (
    <>
      <SectionHead title="عروضي ومزايداتي" />
      <div className="space-y-5">
        <Chips options={TABS} value={tab} onChange={(t) => t && setTab(t)} />
        {!user ? <Loading /> : tab === "bids" ? <Bids uid={user.uid} /> : <Offers key={tab} uid={user.uid} side={tab === "sent" ? "buyerId" : "sellerId"} />}
      </div>
    </>
  );
}

function Offers({ uid, side }: { uid: string; side: "buyerId" | "sellerId" }) {
  const blocked = useBlocked();
  const { value: all, loading, failed } = useWatch<Offer[]>(`${side} ${uid}`, (cb, onErr) => watchOffersOf(uid, side, cb, onErr));
  const [count, setCount] = useState(STEP);
  const value = side === "sellerId" ? all?.filter((o) => !blocked(o.buyerId)) : all;
  if (loading) return <Loading />;
  if (failed && !value) return <Message icon={HandCoins} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (!value?.length) return <Message icon={HandCoins} text={side === "buyerId" ? "لم تقدّم أي عرض سعر بعد" : "لم يصلك أي عرض سعر بعد"} />;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{value.slice(0, count).map((o) => <OfferCard key={o.id} offer={o} uid={uid} />)}</div>
      {value.length > count && <button type="button" onClick={() => setCount(count + STEP)} className="btn-secondary mx-auto flex">عرض المزيد</button>}
    </>
  );
}
function OfferCard({ offer: o, uid }: { offer: Offer; uid: string }) {
  const { value: l, loading } = useRead(o.listingId, () => readListing(o.listingId));
  return (
    <div className="card space-y-3 p-4">
      <Link href={listingPath(o.listingId)} className="line-clamp-2 font-black text-slate-950 hover:underline dark:text-white">{l?.title ?? (loading ? "…" : "لم يعد هذا المنتج متاحاً")}</Link>
      <OfferState offer={o} uid={uid} />
      <OfferButtons offer={o} uid={uid} />
      <Link href={chatPath(o.chatId)} className="block text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">المحادثة</Link>
    </div>
  );
}

function Bids({ uid }: { uid: string }) {
  const feed = useFeed<MyBid>(`bids ${uid}`, (c) => fetchMyBids(uid, c), (b) => b.auctionId, () => true);
  return (
    <FeedGrid feed={feed} idOf={(b) => b.auctionId} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" card={(b) => <BidCard bid={b} uid={uid} />}
      empty={<Message icon={Gavel} text="لم تزايد على أي منتج بعد" />} />
  );
}
function BidCard({ bid: read, uid }: { bid: MyBid; uid: string }) {
  const a = useWatch<Auction>(`auction ${read.auctionId}`, (cb, onErr) => watchAuction(read.auctionId, cb, onErr)).value;
  const first = a?.leader === read.n;
  // It ended while the page was open: the list was read before that.
  const late = useWatch<MyBid[]>(a?.status === "ended" && first && !read.won ? `won ${uid} ${read.listingId}` : null, (cb, onErr) => watchMyBids(uid, read.listingId, cb, onErr)).value;
  const b = late?.find((x) => x.auctionId === read.auctionId) ?? read;
  const won = b.won || (a?.status === "ended" && first);
  return (
    <div className="card space-y-2 p-4">
      <Link href={listingPath(b.listingId)} className="line-clamp-2 font-black text-slate-950 hover:underline dark:text-white">{b.title}</Link>
      <p className="text-sm text-slate-600 dark:text-slate-300">أعلى مزايدة لك: <b>{formatPrice(b.amount)}</b></p>
      {won ? (
        <>
          <p className="flex items-center gap-1.5 text-sm font-black text-emerald-700 dark:text-emerald-300"><Trophy size={16} /> فزت بالمزاد</p>
          {b.chatId && <Link href={chatPath(b.chatId)} className="block text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">محادثة البائع</Link>}
        </>
      ) : a?.status === "live" ? (
        <p className="text-sm font-bold">{first ? <span className="text-emerald-700 dark:text-emerald-300">مزايدتك هي الأعلى</span> : <span className="text-rose-600 dark:text-rose-400">زايد غيرك: {formatPrice(a.current)}</span>}، <Countdown until={a.endsAt} /></p>
      ) : a ? <p className="text-sm text-slate-500 dark:text-slate-400">{a.status === "cancelled" ? "أُلغي المزاد" : "انتهى المزاد ولم تفز"}</p> : null}
    </div>
  );
}
