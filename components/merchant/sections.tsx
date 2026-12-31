"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Building2, Loader2, LogIn, Store as StoreIcon, Wrench } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { ProductCard, PRODUCT_GRID } from "@/components/electronics/card";
import { LinkTile, VerifiedMark } from "@/components/electronics/ui";
import { PropertyCard } from "@/components/real-estate/property-card";
import { GRID as PROPERTY_GRID, Message, Retry } from "@/components/real-estate/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalog, useFavorites } from "@/hooks/electronics/use-electronics";
import { usePaged, type Departments } from "@/hooks/merchant/use-merchant";
import { useFavorites as usePropertyFavorites } from "@/hooks/real-estate/use-real-estate";
import { productsPage, propertiesPage } from "@/lib/merchant/client";
import { departmentLabel } from "@/lib/merchant/core";
import { sortInventory, type StoreSort } from "@/lib/storefront/core";

/** Of a section on "all", and in a page of its own tab. */
const FEW = 6, PAGE = 24;
const LISTING_GRID = "grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3";

const More = ({ loading, onClick }: { loading: boolean; onClick: () => void }) => (
  <div className="flex justify-center pt-5">
    <button type="button" className="btn-secondary" disabled={loading} onClick={onClick}>{loading && <Loader2 size={16} className="animate-spin" />} المزيد</button>
  </div>
);
const Nothing = () => <Message icon={StoreIcon} text="لا توجد إعلانات معروضة هنا حالياً" />;
export const Waiting = () => (
  <div className={LISTING_GRID} role="status" aria-label="جارٍ التحميل">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-56 rounded-2xl" />)}</div>
);

function Paged<T>({ paged: p, few, className, card }: { paged: ReturnType<typeof usePaged<T>>; few: boolean; className: string; card: (x: T) => ReactNode }) {
  if (!p.items.length) {
    if (p.failed) return <Message icon={StoreIcon} text="تعذّر تحميل هذا القسم. تحقّق من اتصالك." action={<Retry onClick={p.more} />} />;
    if (p.loading) return <Waiting />;
    if (!p.hasMore) return <Nothing />;
  }
  return (
    <>
      <div className={className}>{p.items.map(card)}</div>
      {!few && p.failed && <Message icon={StoreIcon} text="تعذّر تحميل المزيد" action={<Retry onClick={p.more} />} />}
      {!few && !p.failed && p.hasMore && <More loading={p.loading} onClick={p.more} />}
    </>
  );
}

function Products({ uid, sort, few }: { uid: string; sort: StoreSort; few: boolean }) {
  const paged = usePaged(`${uid} ${sort} ${few}`, (c) => productsPage(uid, sort, c, few ? FEW : PAGE));
  const { categories } = useCatalog(), favorites = useFavorites();
  return <Paged paged={paged} few={few} className={PRODUCT_GRID}
    card={(l) => <ProductCard key={l.id} listing={l} category={categories.find((c) => c.id === l.categoryId)} favorites={favorites} />} />;
}
function Properties({ uid, sort, few }: { uid: string; sort: StoreSort; few: boolean }) {
  const paged = usePaged(`${uid} ${sort} ${few}`, (c) => propertiesPage(uid, sort, c, few ? FEW : PAGE));
  const favorites = usePropertyFavorites();
  return <Paged paged={paged} few={few} className={PROPERTY_GRID} card={(p) => <PropertyCard key={p.id} property={p} favorites={favorites} />} />;
}

/** One section with its own cards and its own states. `few`: the newest ones, for "all". */
export function Section({ uid, department: d, departments, sort, few = false }: {
  uid: string; department: string; departments: Departments; sort: StoreSort; few?: boolean;
}) {
  const { user } = useAuth();
  const [pages, setPages] = useState(1);
  if (departments.failed(d)) {
    return <Message icon={StoreIcon} text={`تعذّر تحميل قسم ${departmentLabel(d)}. تحقّق من اتصالك.`} action={<Retry onClick={() => departments.retry(d)} />} />;
  }
  if (d === "real_estate") {
    return user ? <Properties uid={uid} sort={sort} few={few} /> : (
      <Message icon={Building2} text="سجّل الدخول لمشاهدة العقارات"
        action={<Link href={`/login?redirect=${encodeURIComponent(`/traders/${uid}`)}`} className="btn-primary"><LogIn size={16} /> تسجيل الدخول</Link>} />
    );
  }
  if (d === "electronics") {
    return <>{departments.storeVerified && <p className="mb-3"><VerifiedMark /></p>}<Products uid={uid} sort={sort} few={few} /></>;
  }
  const all = sortInventory(departments.listings[d] ?? [], sort), shown = all.slice(0, few ? FEW : pages * PAGE);
  return (
    <>
      {d === "services" && departments.providerVisible && (
        <div className="mb-4"><LinkTile href={`/service-providers/${uid}`} icon={Wrench} title="صفحة الخدمات" note="الخدمات والأسعار وتقييمات العملاء" /></div>
      )}
      {shown.length > 0 ? <div className={LISTING_GRID}>{shown.map((l, i) => <ListingCard key={l.id} listing={l} priority={i < 2} />)}</div>
        : !(d === "services" && departments.providerVisible) && <Nothing />}
      {!few && all.length > shown.length && <More loading={false} onClick={() => setPages((n) => n + 1)} />}
    </>
  );
}
