"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight, Check, ChevronLeft, ChevronRight, Clock, FileX, Fingerprint, HandCoins, MapPin, Maximize2, Smartphone, X,
} from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ShareButton } from "@/components/share-button";
import { useAuth } from "@/contexts/AuthContext";
import { useAccount, useCatalog, useFavorites, useListing, useStore, type Favorites } from "@/hooks/electronics/use-electronics";
import { DeliveryButton } from "@/components/delivery/listing-button";
import { draftFromDevice } from "@/lib/delivery/core";
import { record } from "@/lib/electronics/client";
import { isListingVisible, priceNow } from "@/lib/electronics/core";
import type { Item } from "@/lib/electronics/query";
import { CONDITION_LABELS, detailRows, listingLink } from "@/lib/electronics/text";
import { cn, formatPrice, timeAgo } from "@/lib/utils";
import { AuctionOutcome, AuctionPanel } from "./auction";
import { FavoriteButton, Mark, PriceLine, PromoBadge, placeOf, trustMarks } from "./card";
import { ListingContact, ReportLink } from "./contact";
import { BuyerOffer, SellerOffers } from "./offers";
import { Gallery } from "./gallery";
import { OwnerBar, StatusStrip } from "./owner-tools";
import { ListingStaffPanel } from "./staff-tools";
import { Avatar, Block, LOAD_FAILED, Loading, Message, Retry, SectionHead, VerifiedMark } from "./ui";

function Details({ listing: l, mine }: { listing: Item; mine: boolean }) {
  const favorites = useFavorites();
  const { categories, brands } = useCatalog();
  const isStore = l.sellerType === "store" && l.storeId !== null;
  const store = useStore(isStore ? l.storeId : null).value;
  const account = useAccount(l.ownerId);
  const category = categories.find((c) => c.id === l.categoryId) ?? null;
  const brand = brands.find((b) => b.id === l.brandId) ?? null;
  const visible = isListingVisible(l.status, l.expiresAt, Date.now());
  const name = (isStore && (store?.name || l.storeName)) || account?.name || "بائع";
  const seller = { uid: l.ownerId, name, picture: (isStore && store?.logo) || account?.photo || "", account };

  const { loading: checking, isAdmin, user } = useAuth();
  useEffect(() => {
    if (!checking && !mine && visible) record("view", { listingId: l.id });
  }, [checking, mine, visible, l.id]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-7">
        <Gallery listing={l} favorites={mine ? undefined : favorites} />
        {(mine || !visible) && <StatusStrip listing={l} />}
        {isAdmin && <ListingStaffPanel key={l.id} listing={l} />}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <PriceLine listing={l} large />
            {CONDITION_LABELS[l.condition] && <span className="badge">{CONDITION_LABELS[l.condition]}</span>}
            <PromoBadge listing={l} />
          </div>
          <h1 className="mt-2 break-words text-xl font-black leading-9 text-slate-950 dark:text-white sm:text-2xl">{l.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1"><MapPin size={15} /> {placeOf(l)}</span>
            {l.publishedAt && <span suppressHydrationWarning>{timeAgo(l.publishedAt)}</span>}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5 empty:hidden">
            {l.negotiable && <Mark icon={HandCoins}>قابل للتفاوض</Mark>}
            {l.acceptsTradeIn && <Mark icon={ArrowLeftRight}>يقبل الاستبدال</Mark>}
            {trustMarks(l)}
            {l.hasDeviceId && <Mark icon={Fingerprint}>الرقم التسلسلي مسجّل لدى المنصة</Mark>}
          </div>
        </div>
        <Block title="المواصفات">
          <dl className="card grid grid-cols-1 gap-x-8 px-4 sm:grid-cols-2">
            {detailRows(l, category, brand).map((r) => (
              <div key={r.label} className="flex justify-between gap-4 border-b border-slate-100 py-3 text-sm last:border-0 dark:border-slate-800">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">{r.label}</dt>
                <dd dir="auto" className="min-w-0 break-words font-bold text-slate-900 dark:text-white">{r.value}</dd>
              </div>
            ))}
          </dl>
        </Block>
        <Block title="الوصف">
          <p className="whitespace-pre-line break-words text-[15px] leading-8 text-slate-700 dark:text-slate-200">{l.description}</p>
        </Block>
        {l.condition === "used" && category && category.checklist.length > 0 && (
          <Block title="افحص قبل الشراء">
            <ul className="card space-y-2 p-4 text-sm leading-6 text-slate-700 dark:text-slate-200">
              {category.checklist.map((c) => (
                <li key={c.id} className="flex gap-2"><Check size={17} className="mt-1 shrink-0 text-emerald-600" aria-hidden="true" /> {c.textAr}</li>
              ))}
            </ul>
          </Block>
        )}
      </div>
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Link href={isStore ? `/electronics/store/${encodeURIComponent(l.storeId as string)}` : `/traders/${encodeURIComponent(l.ownerId)}`}
          className="card flex items-center gap-3 p-3 transition hover:border-brand-300">
          <Avatar name={name} src={seller.picture} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-black text-slate-900 dark:text-white">{name}</span>
            {isStore && l.storeVerified ? <VerifiedMark /> : <span className="text-xs text-slate-500 dark:text-slate-400">{isStore ? "متجر" : "بائع فردي"}</span>}
          </span>
          <ChevronLeft size={18} className="text-slate-400" />
        </Link>
        {l.contact.from && l.contact.to && (
          <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <Clock size={16} /> <span>أوقات التواصل: من <bdi>{l.contact.from}</bdi> إلى <bdi>{l.contact.to}</bdi></span>
          </p>
        )}
        {l.auctionId && visible ? <AuctionPanel key={l.auctionId} listing={l} mine={mine} />
          : (
            <>
              <AuctionOutcome listing={l} mine={mine} />
              {mine ? <SellerOffers listing={l} /> : visible && <BuyerOffer listing={l} />}
            </>
          )}
        {mine ? <OwnerBar listing={l} /> : visible && <ListingContact listing={l} seller={seller} />}
        {user && <DeliveryButton draft={draftFromDevice(l, user.uid, Date.now())} />}
        <div className="flex items-center justify-center gap-1">
          {visible && <ShareButton title={l.title} text={`${l.title}\n${l.auctionId ? "مزاد" : formatPrice(priceNow(l, Date.now()))}`} url={listingLink(l.id)} />}
          <ReportLink label="الإبلاغ عن الإعلان" targetUserId={l.ownerId} listingId={l.id} />
        </div>
      </aside>
    </div>
  );
}

/** `initial`: the listing as the server saw it, shown until the live one arrives. */
export function ProductDetails({ id, initial = null }: { id: string; initial?: Item | null }) {
  const { user, isAdmin } = useAuth();
  const live = useListing(id);
  const l = live.value ?? (live.loading || live.failed ? initial : null);
  const mine = !!l && l.ownerId === user?.uid;
  // The rules let staff read every status.
  const open = l && (mine || isAdmin || isListingVisible(l.status, l.expiresAt, Date.now()));
  return (
    <>
      <SectionHead title="تفاصيل المنتج" heading={false} />
      {open ? <Details listing={l} mine={mine} />
        : live.loading ? <Loading />
        : live.failed ? <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />
        : <Message icon={FileX} text="لم يعد هذا المنتج متاحاً" action={<Link href="/electronics" className="btn-primary">تصفّح الإلكترونيات</Link>} />}
    </>
  );
}
