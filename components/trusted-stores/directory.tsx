"use client";

import { useState } from "react";
import { notFound } from "next/navigation";
import { MapPin, Search, Store as StoreIcon } from "lucide-react";
import { Chip, FeedGrid, LOAD_FAILED, Loading, Message, Retry, tool } from "@/components/electronics/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useBlocked, useFeed } from "@/hooks/electronics/use-electronics";
import { useTrustedStores } from "@/hooks/use-trusted-stores";
import { CITIES } from "@/lib/electronics/core";
import { fetchStores } from "@/lib/trusted-stores/client";
import { ACTIVITIES, type Activity, type Filter, type TrustedStore } from "@/lib/trusted-stores/core";
import { ACTIVITY_ICONS, TrustedStoreCard } from "./card";

const EVERY: Filter = { activity: null, city: null, text: "" };
export const STORES_GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

/** Every trusted store. While it is closed only staff find a page here. */
export function TrustedStoresDirectory() {
  const { loading } = useAuth();
  const { open, offline, activities } = useTrustedStores();
  if (open === null || (!open && loading)) return <Loading />;
  if (!open && offline) return <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (!open) notFound();
  return <Stores activities={activities} />;
}

function Stores({ activities }: { activities: Activity[] }) {
  const [filter, setFilter] = useState(EVERY);
  const [text, setText] = useState("");
  const blocked = useBlocked();
  const all = useFeed<TrustedStore>(`trusted ${activities} ${JSON.stringify(filter)}`, (c) => fetchStores(activities, filter, c), (s) => s.id, () => true, true);
  const feed = { ...all, items: all.items.filter((s) => !blocked(s.uid)) };
  const used = filter.activity !== null || filter.city !== null || filter.text !== "";
  return (
    <div dir="rtl" className="container py-6 sm:py-10">
      <h1 className="text-2xl font-black text-slate-950 dark:text-white sm:text-3xl">المتاجر الموثوقة</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">تصفح أفضل المعارض والمكاتب والمحلات المعتمدة لدى براتشو</p>
      <div className="my-6 space-y-3">
        <form role="search" className="flex max-w-2xl gap-2" onSubmit={(e) => {
          e.preventDefault();
          setFilter({ ...filter, text: text.trim() });
        }}>
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input type="search" enterKeyHint="search" dir="auto" className="input h-12 pr-11" maxLength={60} value={text} placeholder="ابحث باسم المتجر" aria-label="ابحث باسم المتجر"
              onChange={(e) => {
                setText(e.target.value);
                if (!e.target.value && filter.text) setFilter({ ...filter, text: "" });
              }} />
          </div>
          <button type="submit" className="btn-primary h-12">بحث</button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <Chip selected={filter.activity === null} onClick={() => setFilter({ ...filter, activity: null })}>الكل</Chip>
          {activities.map((a) => (
            <Chip key={a} icon={ACTIVITY_ICONS[a]} selected={filter.activity === a} onClick={() => setFilter({ ...filter, activity: a })}>{ACTIVITIES[a].plural}</Chip>
          ))}
          <label className={tool}>
            <MapPin size={16} aria-hidden="true" />
            <select aria-label="المدينة" value={filter.city ?? ""} onChange={(e) => setFilter({ ...filter, city: e.target.value || null })} className="bg-transparent outline-none dark:bg-slate-900">
              <option value="">كل المدن</option>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
      </div>
      <FeedGrid feed={feed} idOf={(s) => s.id} className={STORES_GRID} card={(s) => <TrustedStoreCard store={s} className="h-full" />}
        empty={<Message icon={StoreIcon} text={used ? "لا توجد متاجر تطابق بحثك" : "لا توجد متاجر حالياً"}
          action={used && <button type="button" className="btn-secondary" onClick={() => (setText(""), setFilter(EVERY))}>مسح البحث والفلاتر</button>} />} />
    </div>
  );
}
