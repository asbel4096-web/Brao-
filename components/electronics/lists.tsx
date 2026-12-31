"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChartColumn, FileX, HandCoins, Heart, Smartphone, Store as StoreIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalog, useFavorites, useFeed } from "@/hooks/electronics/use-electronics";
import { fetchMine, isListedForOwner, readListing } from "@/lib/electronics/client";
import { isListingVisible } from "@/lib/electronics/core";
import type { Item } from "@/lib/electronics/query";
import { FavoriteButton, PRODUCT_GRID, ProductCard } from "./card";
import { OwnerBar, StatusStrip } from "./owner-tools";
import { FeedGrid, LOAD_FAILED, LinkTile, Loading, Message, Retry, SectionHead } from "./ui";

export function MyProducts() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { categories } = useCatalog();
  const feed = useFeed<Item>(uid && `mine:${uid}`, (c) => fetchMine(uid as string, c), (l) => l.id, isListedForOwner);
  // Read again after an action; null: the owner deleted it.
  const [changed, setChanged] = useState<Record<string, Item | null>>({});
  const reload = async (id: string) => {
    const l = await readListing(id, true);
    setChanged((c) => ({ ...c, [id]: l && isListedForOwner(l) ? l : null }));
  };
  const shown = { ...feed, items: feed.items.flatMap((l) => (l.id in changed ? changed[l.id] ?? [] : l)) };
  return (
    <>
      <SectionHead title="إعلاناتي في الإلكترونيات" />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <LinkTile href="/electronics/my-store" icon={StoreIcon} title="متجري" note="صفحة باسمك تجمع منتجاتك" />
        <LinkTile href="/electronics/stats" icon={ChartColumn} title="إحصائياتي" note="المشاهدات والتواصل وأوقات النشاط" />
        <LinkTile href="/electronics/deals" icon={HandCoins} title="عروضي ومزايداتي" note="عروض الأسعار التي قدّمتها ووصلتك، ومزايداتك" />
      </div>
      <FeedGrid feed={shown} idOf={(l) => l.id} className="grid gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3"
        empty={<Message icon={Smartphone} text="لم تضف أي منتج بعد" action={<Link href="/electronics/add" className="btn-action">أضف منتجك</Link>} />}
        card={(l) => (
          <ProductCard listing={l} category={categories.find((c) => c.id === l.categoryId)} footer={(
            <div className="space-y-3 border-t border-slate-100 p-3 dark:border-slate-800">
              <StatusStrip listing={l} />
              <OwnerBar listing={l} onChanged={() => reload(l.id)} />
            </div>
          )} />
        )} />
    </>
  );
}

/** Listings read at a time: each is one read. */
const STEP = 12;

export function FavoriteProducts() {
  const favorites = useFavorites();
  const { categories } = useCatalog();
  const [read, setRead] = useState<Record<string, Item | null | "failed">>({});
  const [count, setCount] = useState(STEP);
  const asked = useRef(new Set<string>());
  const ids = favorites.ids?.slice(0, count) ?? [];
  const wanted = ids.join();
  const ask = (id: string) => {
    asked.current.add(id);
    readListing(id).then((l) => setRead((r) => ({ ...r, [id]: l })), () => setRead((r) => ({ ...r, [id]: "failed" })));
  };
  useEffect(() => {
    for (const id of wanted ? wanted.split(",") : []) if (!asked.current.has(id)) ask(id);
  }, [wanted]);
  return (
    <>
      <SectionHead title="الإلكترونيات المفضلة" />
      {favorites.ids === null
        ? favorites.failed ? <Message icon={Heart} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} /> : <Loading />
        : !ids.length ? <Message icon={Heart} text="اضغط القلب على أي منتج لتجده هنا" action={<Link href="/electronics" className="btn-primary">تصفّح الإلكترونيات</Link>} /> : (
          <>
            <div className={PRODUCT_GRID}>
              {ids.map((id) => {
                const l = read[id];
                if (l === undefined) return <div key={id} className="skeleton h-72" />;
                if (l && l !== "failed" && isListingVisible(l.status, l.expiresAt, Date.now())) {
                  return <ProductCard key={id} listing={l} category={categories.find((c) => c.id === l.categoryId)} favorites={favorites} />;
                }
                return (
                  <div key={id} className="card relative grid min-h-48 place-items-center p-4 text-center text-sm font-bold text-slate-500 dark:text-slate-400">
                    {l === "failed" ? <Retry onClick={() => ask(id)} /> : <span><FileX className="mx-auto mb-2" size={30} /> لم يعد هذا المنتج متاحاً</span>}
                    <FavoriteButton id={id} favorites={favorites} className="absolute left-3 top-3" />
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
