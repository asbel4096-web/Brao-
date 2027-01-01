"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Heart, PackageX } from "lucide-react";
import { FavoriteButton } from "@/components/electronics/card";
import { ReportLink } from "@/components/electronics/contact";
import { Gallery } from "@/components/electronics/gallery";
import { Block, LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { ShareButton } from "@/components/share-button";
import { useAuth } from "@/contexts/AuthContext";
import { useCar, usePart, usePartFavorites } from "@/hooks/parts-stores/use-parts";
import { openPart, record } from "@/lib/parts-stores/client";
import {
  AVAILABILITY, CATEGORIES, CONDITIONS, ORIGINALITY, REPORT_TARGETS, itemLink, priceLabel, type PartsItem, type PartsShop,
} from "@/lib/parts-stores/core";
import { formatCar, itemFit } from "@/lib/parts-stores/fit";
import { cn } from "@/lib/utils";
import { draftFromPart } from "@/lib/delivery/core";
import { FitText, ITEMS_GRID, PartCard, ShopTile } from "./card";
import { CarBar } from "./car-bar";
import { ShopContact } from "./contact";
import { ItemStaffPanel } from "./staff-tools";
import { PartsHead, categoryIcon, stockColor } from "./ui";

const DeliveryButton = dynamic(() => import("@/components/delivery/listing-button").then((m) => m.DeliveryButton), { ssr: false });

function PartBody({ item: i, shop: s, mine }: { item: PartsItem; shop: PartsShop; mine: boolean }) {
  const { user, loading: checking } = useAuth();
  const favorites = usePartFavorites();
  const [car] = useCar();
  const open = i.shown && s.visible;
  useEffect(() => {
    if (!checking && !mine && open) record("view", { itemId: i.id });
  }, [checking, mine, open, i.id]);
  const rows: [string, string | null][] = [
    ["القسم", CATEGORIES[i.categoryId]], ["الحالة", CONDITIONS[i.condition]], ["الأصالة", i.originality && ORIGINALITY[i.originality]],
    ["رقم القطعة", i.partNumber], ["الشركة المصنّعة", i.maker],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-7">
        <Gallery listing={{ id: i.id, title: i.name, images: i.images }} favorites={mine ? undefined : favorites} icon={categoryIcon(i.categoryId)} />
        <div>
          <h1 className="break-words text-xl font-black leading-9 text-slate-950 dark:text-white sm:text-2xl"><bdi>{i.name}</bdi></h1>
          <p className={cn("mt-1 text-2xl font-black", i.price === null ? "text-slate-600 dark:text-slate-300" : "text-brand-700 dark:text-brand-300")}>{priceLabel(i)}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span className={cn("font-bold", stockColor(i))}>{AVAILABILITY[i.availability]}</span>
            <FitText item={i} fit={car && itemFit(i, car.car)} />
          </p>
        </div>
        <CarBar />
        <dl className="card px-4">
          {rows.filter(([, v]) => v).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-b border-slate-100 py-3 text-sm last:border-0 dark:border-slate-800">
              <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
              <dd dir="auto" className="min-w-0 break-words font-bold text-slate-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
        <Block title="السيارات المتوافقة كما كتبها البائع">
          {i.universal ? <p className="text-sm text-slate-700 dark:text-slate-200">كل السيارات</p>
            : !i.cars.length ? <p className="text-sm text-slate-700 dark:text-slate-200">لم يذكرها البائع. اسأله قبل الشراء.</p>
            : <ul className="list-inside list-disc space-y-1 text-sm text-slate-700 dark:text-slate-200">{i.cars.map((c, k) => <li key={k}><bdi>{formatCar(c)}</bdi></li>)}</ul>}
        </Block>
        {i.description && <Block title="الوصف"><p className="whitespace-pre-line break-words text-[15px] leading-8 text-slate-700 dark:text-slate-200">{i.description}</p></Block>}
      </div>
      <aside className="space-y-4">
        <h2 className="text-lg font-black text-slate-950 dark:text-white">المحل</h2>
        <ShopTile shop={s} />
        {mine ? <Link href="/parts/my-store" className="btn-primary w-full">إدارة المحل</Link> : open && <ShopContact shop={s} item={i} />}
        {open && user && <DeliveryButton draft={draftFromPart(i, s, user.uid)} />}
        {open && <ShareButton title={i.name} text={`${i.name} - ${priceLabel(i)}`} url={itemLink(i.id)} />}
        {!mine && open && <div className="flex justify-center"><ReportLink label="الإبلاغ عن القطعة" targetUserId={i.ownerId} about={{ targetType: REPORT_TARGETS.item, partsItemId: i.id }} /></div>}
      </aside>
    </div>
  );
}

const Gone = () => <Message icon={PackageX} text="لم تعد هذه القطعة متاحة" action={<Link href="/parts/stores" className="btn-primary">محلات قطع الغيار</Link>} />;

/** `initial`: the part as the server saw it, shown until it is read again. */
export function PartPage({ id, initial = null }: { id: string; initial?: { item: PartsItem; shop: PartsShop } | null }) {
  const uid = useAuth().user?.uid;
  const read = usePart(id);
  const p = read.value ?? (read.loading || read.failed ? initial : null);
  return (
    <>
      <PartsHead title="قطعة غيار" heading={false} />
      {p && <div className="mb-6 empty:hidden"><ItemStaffPanel item={p.item} onChanged={read.retry} /></div>}
      {p ? <PartBody item={p.item} shop={p.shop} mine={p.item.ownerId === uid} />
        : read.loading ? <Loading />
        : read.failed ? <Message icon={PackageX} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />
        : <Gone />}
    </>
  );
}

const STEP = 12;
/** The saved parts, newest first. Those that are gone say so and can be taken off. */
export function FavoriteParts() {
  const favorites = usePartFavorites();
  const [read, setRead] = useState<Record<string, PartsItem | null | "failed">>({});
  const [count, setCount] = useState(STEP);
  const asked = useRef(new Set<string>());
  const ids = favorites.ids?.slice(0, count) ?? [];
  const wanted = ids.join();
  const ask = (id: string) => {
    asked.current.add(id);
    openPart(id).then((p) => setRead((r) => ({ ...r, [id]: p?.item ?? null })), () => setRead((r) => ({ ...r, [id]: "failed" })));
  };
  useEffect(() => {
    for (const id of wanted ? wanted.split(",") : []) if (!asked.current.has(id)) ask(id);
  }, [wanted]);
  return (
    <>
      <PartsHead title="القطع المفضلة" />
      {favorites.ids === null ? (favorites.failed ? <Message icon={Heart} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} /> : <Loading />)
        : !ids.length ? <Message icon={Heart} text="اضغط القلب على أي قطعة لتجدها هنا" action={<Link href="/parts/stores" className="btn-primary">محلات قطع الغيار</Link>} /> : (
          <>
            <div className={ITEMS_GRID}>
              {ids.map((id) => {
                const i = read[id];
                if (i === undefined) return <div key={id} className="skeleton h-32" />;
                if (i && i !== "failed" && i.shown) return <PartCard key={id} item={i} withShop favorites={favorites} />;
                return (
                  <div key={id} className="card relative grid min-h-32 place-items-center p-4 text-center text-sm font-bold text-slate-600 dark:text-slate-300">
                    {i === "failed" ? <Retry onClick={() => ask(id)} /> : <span><PackageX className="mx-auto mb-2" size={26} aria-hidden="true" /> لم تعد هذه القطعة متاحة</span>}
                    <FavoriteButton id={id} favorites={favorites} className="absolute left-2 top-2" />
                  </div>
                );
              })}
            </div>
            {(favorites.ids?.length ?? 0) > count && <button type="button" onClick={() => setCount(count + STEP)} className="btn-secondary mx-auto mt-6 flex">عرض المزيد</button>}
          </>
        )}
    </>
  );
}
