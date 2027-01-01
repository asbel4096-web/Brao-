"use client";

import { useState } from "react";
import { MapPin, Store as StoreIcon } from "lucide-react";
import { FeedGrid, Message, tool } from "@/components/electronics/ui";
import { useBlocked, useFeed } from "@/hooks/electronics/use-electronics";
import { usePartFavorites } from "@/hooks/parts-stores/use-parts";
import { CITIES } from "@/lib/electronics/core";
import { fetchShops } from "@/lib/parts-stores/client";
import type { PartsShop } from "@/lib/parts-stores/core";
import { isEnough } from "@/lib/parts-stores/search";
import { ShopTile } from "./card";
import { PartsResults, PartsSearchBox, usePartsSearch } from "./search-list";
import { PartsHead } from "./ui";

/** Every approved shop, and one search in the parts of all of them. */
export function ShopsDirectory() {
  const search = usePartsSearch(null);
  const favorites = usePartFavorites();
  return (
    <>
      <PartsHead title="محلات قطع الغيار" back={false} />
      <div className="mb-6"><PartsSearchBox {...search} /></div>
      {isEnough(search.query) ? <PartsResults query={search.query} favorites={favorites} /> : (
        <>
          {search.query.categoryId && <p role="status" className="mb-4 text-sm font-bold text-slate-700 dark:text-slate-200">اكتب اسم القطعة أو اختر سيارتك لنبحث في كل المحلات</p>}
          <Shops />
        </>
      )}
    </>
  );
}

function Shops() {
  const [city, setCity] = useState("");
  const blocked = useBlocked();
  const all = useFeed<PartsShop>(`parts shops ${city}`, (c) => fetchShops(city || null, c), (s) => s.uid, (s) => s.visible, true);
  const feed = { ...all, items: all.items.filter((s) => !blocked(s.uid)) };
  return (
    <section aria-labelledby="parts-shops">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="parts-shops" className="text-lg font-black text-slate-950 dark:text-white">المحلات</h2>
        <label className={tool}>
          <MapPin size={16} aria-hidden="true" />
          <select aria-label="المدينة" value={city} onChange={(e) => setCity(e.target.value)} className="bg-transparent outline-none dark:bg-slate-900">
            <option value="">كل المدن</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <FeedGrid feed={feed} idOf={(s) => s.uid} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" card={(s) => <ShopTile shop={s} />}
        empty={<Message icon={StoreIcon} text="لا توجد محلات هنا بعد" />} />
    </section>
  );
}
