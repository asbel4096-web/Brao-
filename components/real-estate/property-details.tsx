"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, ChevronLeft, ChevronRight, ExternalLink, FileX, MapPin, Maximize2, X } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ShareButton } from "@/components/share-button";
import { useAuth } from "@/contexts/AuthContext";
import { useAdvertiser, useFavorites, useProperty, type Favorites } from "@/hooks/real-estate/use-real-estate";
import { AMENITIES, isFeatured, isPropertyVisible, propertyPath, type Property } from "@/lib/real-estate/core";
import { SITE_URL } from "@/lib/seo";
import { cn, formatNumber, formatPrice, timeAgo } from "@/lib/utils";
import { AdvertiserTile, ContactBar, ReportLink } from "./contact";
import { OwnerBar, StatusStrip } from "./owner-tools";
import { FavoriteButton, placeOf } from "./property-card";
import { PlaceMap } from "./property-map";
import { PropertyStaffPanel } from "./staff-tools";
import { Loading, Message, Retry, SectionHead } from "./ui";

function Gallery({ property: p, favorites }: { property: Property; favorites?: Favorites }) {
  const [at, setAt] = useState(0);
  const [large, setLarge] = useState(false);
  const n = p.images.length, i = Math.min(at, Math.max(0, n - 1));
  const go = (d: number) => setAt((i + d + n) % n);
  const arrow = "absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white transition hover:bg-black/70";
  if (!n)
    return <div className="grid aspect-[4/3] place-items-center rounded-3xl bg-slate-100 dark:bg-slate-800"><Building2 size={60} className="text-slate-300" /></div>;
  const arrows = n > 1 && (
    <>
      <button type="button" onClick={() => go(-1)} aria-label="الصورة السابقة" className={cn(arrow, "right-3")}><ChevronRight size={22} /></button>
      <button type="button" onClick={() => go(1)} aria-label="الصورة التالية" className={cn(arrow, "left-3")}><ChevronLeft size={22} /></button>
    </>
  );
  return (
    <div className="space-y-2" onKeyDown={(e) => {
      if (e.key === "Escape") setLarge(false);
      if (n > 1 && e.key === "ArrowLeft") go(1);
      if (n > 1 && e.key === "ArrowRight") go(-1);
    }}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-100 dark:bg-slate-800">
        <SmartImage key={p.images[i]} src={p.images[i]} alt={`${p.title} - صورة ${i + 1}`} boxRatio={4 / 3} fit="contain" priority sizes="(max-width: 1024px) 100vw, 760px" />
        {arrows}
        <span dir="ltr" className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white">{i + 1} / {n}</span>
        <button type="button" onClick={() => setLarge(true)} aria-label="تكبير الصورة" className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-black/50 text-white">
          <Maximize2 size={17} />
        </button>
        {favorites && <FavoriteButton id={p.id} favorites={favorites} className="absolute left-3 top-3" />}
      </div>
      {n > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto p-0.5">
          {p.images.map((src, k) => (
            <button key={src} type="button" onClick={() => setAt(k)} aria-label={`الصورة ${k + 1}`} aria-current={k === i}
              className={cn("relative h-16 w-20 shrink-0 overflow-hidden rounded-xl", k === i && "ring-2 ring-brand-600")}>
              <SmartImage src={src} alt="" boxRatio={1.25} sizes="80px" />
            </button>
          ))}
        </div>
      )}
      {large && (
        <div role="dialog" aria-modal="true" aria-label={p.title} className="fixed inset-0 z-[100] bg-black">
          <SmartImage src={p.images[i]} alt={`${p.title} - صورة ${i + 1}`} fit="contain" sizes="100vw" />
          {arrows}
          <button type="button" autoFocus onClick={() => setLarge(false)} aria-label="إغلاق" className="absolute left-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/20 text-white">
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="mb-3 text-lg font-black text-slate-950 dark:text-white">{title}</h2>
    {children}
  </section>
);

function Details({ property: p, mine, reportId }: { property: Property; mine: boolean; reportId: string | null }) {
  const favorites = useFavorites();
  const advertiser = useAdvertiser(p.ownerId);
  const visible = isPropertyVisible(p.status, p.expiresAt, Date.now());
  const facts: [string, string][] = [["نوع العقار", p.typeLabel]];
  if (p.area > 0) facts.push(["المساحة", `${formatNumber(p.area)} م²`]);
  if (p.rooms !== null) facts.push(["عدد الغرف", String(p.rooms)]);
  if (p.bathrooms !== null) facts.push(["عدد الحمامات", String(p.bathrooms)]);
  if (p.floor !== null) facts.push(["الطابق", String(p.floor)]);
  const amenities = p.amenities.map((a) => AMENITIES[a]).filter(Boolean);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-7">
        <Gallery property={p} favorites={mine ? undefined : favorites} />
        {(mine || !visible) && <StatusStrip property={p} />}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-2xl font-black text-brand-700 dark:text-brand-300 sm:text-3xl">{formatPrice(p.price)}</p>
            {p.periodLabel && <span className="text-sm font-bold text-slate-500">{p.periodLabel}</span>}
            <span className="badge">{p.purposeLabel}</span>
            {isFeatured(p, Date.now()) && <span className="badge-action">مميز</span>}
          </div>
          <h1 className="mt-2 text-xl font-black leading-9 text-slate-950 dark:text-white sm:text-2xl">{p.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1"><MapPin size={15} /> {placeOf(p)}</span>
            {p.publishedAt && <span>{timeAgo(p.publishedAt)}</span>}
          </p>
        </div>
        {p.video && (
          <Block title="فيديو العقار">
            <video src={p.video.url} controls playsInline preload="none" poster={p.images[0]} className="max-h-[70vh] w-full rounded-3xl bg-black" />
          </Block>
        )}
        <Block title="تفاصيل العقار">
          <dl className="card grid grid-cols-1 gap-x-8 px-4 sm:grid-cols-2">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-slate-100 py-3 text-sm last:border-0 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
                <dd dir="auto" className="font-bold text-slate-900 dark:text-white">{v}</dd>
              </div>
            ))}
          </dl>
        </Block>
        {amenities.length > 0 && (
          <Block title="المميزات">
            <div className="flex flex-wrap gap-2">{amenities.map((a) => <span key={a} className="badge px-4 py-2 text-[13px]">{a}</span>)}</div>
          </Block>
        )}
        <Block title="الوصف">
          <p className="whitespace-pre-line break-words text-[15px] leading-8 text-slate-700 dark:text-slate-200">{p.description}</p>
        </Block>
        {p.location && (
          <Block title="الموقع">
            <PlaceMap key={`${p.location.lat},${p.location.lng}`} point={p.location} approximate={p.locationApproximate} />
            {p.locationApproximate ? (
              <p className="mt-2 text-xs text-slate-500">موقع تقريبي. اسأل المعلن عن المكان بالضبط.</p>
            ) : (
              <a href={`https://www.google.com/maps/search/?api=1&query=${p.location.lat},${p.location.lng}`} target="_blank" rel="noopener noreferrer" className="btn-ghost mt-2">
                <ExternalLink size={16} /> افتح في الخرائط
              </a>
            )}
          </Block>
        )}
      </div>
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <PropertyStaffPanel property={p} reportId={reportId} />
        <AdvertiserTile uid={p.ownerId} advertiser={advertiser} advertiserType={p.advertiserType} />
        {mine ? <OwnerBar property={p} /> : <ContactBar ownerId={p.ownerId} advertiser={advertiser} property={p} phone={p.contactPhone} />}
        <div className="flex items-center justify-center gap-1">
        {visible && <ShareButton title={p.title} text={`${p.title}\n${formatPrice(p.price)}`} url={`${SITE_URL}${propertyPath(p.id)}`} />}
        <ReportLink label="الإبلاغ عن الإعلان" targetUserId={p.ownerId} propertyId={p.id} />
        </div>
      </aside>
    </div>
  );
}

export function PropertyDetails({ id }: { id: string }) {
  const { user, isAdmin } = useAuth();
  const { value: p, loading, failed } = useProperty(id);
  const reportId = useSearchParams().get("report");
  const mine = !!p && p.ownerId === user?.uid;
  // The rules let staff read every status.
  const open = p && (mine || isAdmin || isPropertyVisible(p.status, p.expiresAt, Date.now()));
  return (
    <>
      <SectionHead title="تفاصيل العقار" />
      {open ? <Details property={p} mine={mine} reportId={reportId} />
        : loading ? <Loading />
        : failed ? <Message icon={Building2} text="تعذّر تحميل العقارات. تحقّق من اتصالك." action={<Retry onClick={() => window.location.reload()} />} />
        : <Message icon={FileX} text="لم يعد هذا العقار متاحاً" action={<Link href="/real-estate" className="btn-primary">تصفّح العقارات</Link>} />}
    </>
  );
}
