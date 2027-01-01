"use client";

import { useEffect, useRef, useState } from "react";
import { PackageSearch, Search } from "lucide-react";
import { Chip, FeedGrid, Message } from "@/components/electronics/ui";
import type { Favorites } from "@/hooks/electronics/use-electronics";
import { useCar, usePartsFeed } from "@/hooks/parts-stores/use-parts";
import { CATEGORIES } from "@/lib/parts-stores/core";
import { isEnough, type Query } from "@/lib/parts-stores/search";
import { ITEMS_GRID, PartCard } from "./card";
import { CarBar } from "./car-bar";
import { categoryIcon } from "./ui";

/** What is typed and the category, kept in the address, so coming back from a part finds the same list. */
export function usePartsSearch(storeUid: string | null): { query: Query; setText: (s: string) => void; setCategory: (c: string | null) => void } {
  const [car] = useCar();
  const [asked, setAsked] = useState<{ text: string; categoryId: string | null }>({ text: "", categoryId: null });
  useEffect(() => {
    const at = new URLSearchParams(window.location.search);
    const c = at.get("category");
    setAsked({ text: (at.get("q") ?? "").slice(0, 60), categoryId: c && c in CATEGORIES ? c : null });
  }, []);
  const set = (now: typeof asked) => {
    setAsked(now);
    const at = new URL(window.location.href);
    for (const [k, v] of [["q", now.text], ["category", now.categoryId]] as const) v ? at.searchParams.set(k, v) : at.searchParams.delete(k);
    window.history.replaceState(window.history.state, "", at);
  };
  return {
    query: { storeUid, text: asked.text, car: car?.car ?? null, categoryId: asked.categoryId },
    setText: (text) => set({ ...asked, text }),
    setCategory: (categoryId) => set({ ...asked, categoryId }),
  };
}

/** The words, the car and the category a buyer looks with. The words are used a moment after typing stops. */
export function PartsSearchBox({ query, setText, setCategory }: ReturnType<typeof usePartsSearch>) {
  const [typed, setTyped] = useState(query.text);
  const wait = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => setTyped(query.text), [query.text]);
  useEffect(() => () => clearTimeout(wait.current), []);
  const type = (s: string, now = false) => {
    setTyped(s);
    clearTimeout(wait.current);
    if (now || !s) setText(s.trim());
    else wait.current = setTimeout(() => setText(s.trim()), 450);
  };
  return (
    <div className="space-y-3">
      <form role="search" className="relative max-w-2xl" onSubmit={(e) => (e.preventDefault(), type(typed, true))}>
        <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input type="search" enterKeyHint="search" dir="auto" className="input h-12 pr-11" maxLength={60} value={typed} placeholder="اسم القطعة أو رقمها" aria-label="اسم القطعة أو رقمها" onChange={(e) => type(e.target.value)} />
      </form>
      <CarBar />
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0" role="group" aria-label="القسم">
        <Chip selected={query.categoryId === null} onClick={() => setCategory(null)}>الكل</Chip>
        {Object.entries(CATEGORIES).map(([id, label]) => (
          <Chip key={id} icon={categoryIcon(id)} selected={query.categoryId === id} onClick={() => setCategory(id)}>{label}</Chip>
        ))}
      </div>
    </div>
  );
}

export function PartsResults({ query, favorites }: { query: Query; favorites?: Favorites }) {
  const feed = usePartsFeed(isEnough(query) ? query : null);
  const asked = query.text || query.car || query.categoryId;
  return (
    <FeedGrid feed={feed} idOf={(h) => h.item.id} className={ITEMS_GRID} card={(h) => <PartCard item={h.item} fit={h.fit} withShop={query.storeUid === null} favorites={favorites} />}
      empty={<Message icon={PackageSearch} text={asked ? "لا توجد قطع تطابق بحثك. جرّب اسماً أقصر أو قسماً آخر." : "لم يضف المحل قطعاً بعد"} />} />
  );
}
