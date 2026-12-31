import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ListingCard } from "@/components/listing-card";
import { JsonLd } from "@/components/seo/json-ld";
import { MerchantPage, StaffMerchant } from "@/components/merchant/page";
import { TraderStorefront } from "@/components/trader/trader-storefront";
import { departmentOf } from "@/lib/merchant/core";
import { FIRST } from "@/lib/merchant/read";
import { merchantState } from "@/lib/merchant/server";
import { pageMetadata } from "@/lib/seo";
import { breadcrumbLd, dealerLd, merchantLd, merchantMeta } from "@/lib/seo-market";
import { dealerState } from "@/lib/seo-server";

/** The merchant of this account with what a guest can see of it; null: the showroom page as it was. */
async function merchantOf(uid: string) {
  const [m, s] = await Promise.all([merchantState(uid), dealerState(uid)]);
  if (!m || s.state !== "public") return null;
  const listings = s.listings.filter((l) => m.merchant.departments.includes(departmentOf(l)));
  const items = [...listings.slice(0, FIRST * 2).map((l) => ({ name: l.title, path: `/listings/${l.id}`, image: l.images[0] ?? null })), ...m.electronics];
  return { ...m, path: s.path, listings: listings.slice(0, FIRST), items };
}

/**
 * The store page of one account, at /traders/{uid} and /@{handle}; both name the same canonical address.
 * Only verified dealers with something for sale are offered to search engines: a private seller's
 * profile opens for people but is not listed.
 */
export async function dealerMetadata(uid: string): Promise<Metadata> {
  const m = await merchantOf(uid);
  if (m) return pageMetadata(merchantMeta(m.merchant, m.path, m.items.length));
  const s = await dealerState(uid);
  if (s.state === "missing") notFound();
  if (s.state !== "public") return { title: "معرض سيارات" };
  const { dealer: d, listings, path } = s;
  return pageMetadata({
    title: `${d.name}${d.verifiedDealer ? " - معرض سيارات" : ""}${d.city ? ` في ${d.city}` : ""}`,
    description: d.bio || `الإعلانات المعروضة من ${d.name} على براتشو كار${d.city ? ` في ${d.city}` : ""}.`,
    path,
    image: d.cover || d.image || undefined,
    index: d.verifiedDealer && listings.length > 0,
  });
}

export async function DealerPage({ uid, handle }: { uid: string; handle?: string }) {
  const m = await merchantOf(uid);
  if (m) {
    return (
      <>
        <JsonLd
          data={[
            ...merchantLd(m.merchant, m.path, m.items),
            breadcrumbLd([{ name: "الرئيسية", path: "/" }, { name: "المعارض", path: "/traders" }, { name: m.merchant.name, path: m.path }]),
          ]}
        />
        <MerchantPage uid={uid} merchant={m.merchant} path={m.path} realEstate={m.realEstate}
          preview={(
            <>
              {m.listings.length > 0 && <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">{m.listings.map((l, i) => <ListingCard key={l.id} listing={l} priority={i < 2} />)}</div>}
              {m.electronics.length > 0 && <ul className="mt-4 space-y-2">{m.electronics.map((x) => <li key={x.path}><Link href={x.path} className="font-bold text-brand-700 dark:text-brand-300">{x.name}</Link></li>)}</ul>}
            </>
          )} />
      </>
    );
  }
  const s = await dealerState(uid);
  if (s.state === "missing") notFound();
  if (s.state !== "public") return <StaffMerchant uid={uid}><TraderStorefront uid={uid} handle={handle} /></StaffMerchant>;
  const { dealer: d, listings, path } = s;
  return (
    <>
      <JsonLd
        data={[
          dealerLd(d, path),
          breadcrumbLd([{ name: "الرئيسية", path: "/" }, { name: "المعارض", path: "/traders" }, { name: d.name, path }]),
        ]}
      />
      <StaffMerchant uid={uid}><TraderStorefront
        uid={uid}
        handle={handle}
        fallback={
          <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">{d.name}</h1>
            {d.city && <p className="mt-1 text-sm text-slate-500">{d.city}</p>}
            {d.bio && <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-600 dark:text-slate-300">{d.bio}</p>}
            <div className="mt-5 grid grid-cols-2 gap-3">
              {listings.map((l, i) => <ListingCard key={l.id} listing={l} priority={i < 2} />)}
            </div>
          </section>
        }
      /></StaffMerchant>
    </>
  );
}
