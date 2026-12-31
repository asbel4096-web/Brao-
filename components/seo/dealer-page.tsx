import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingCard } from "@/components/listing-card";
import { JsonLd } from "@/components/seo/json-ld";
import { TraderStorefront } from "@/components/trader/trader-storefront";
import { pageMetadata } from "@/lib/seo";
import { breadcrumbLd, dealerLd } from "@/lib/seo-market";
import { dealerState } from "@/lib/seo-server";

/**
 * The store page of one account, at /traders/{uid} and /@{handle}; both name the same canonical address.
 * Only verified dealers with something for sale are offered to search engines: a private seller's
 * profile opens for people but is not listed.
 */
export async function dealerMetadata(uid: string): Promise<Metadata> {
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
  const s = await dealerState(uid);
  if (s.state === "missing") notFound();
  if (s.state !== "public") return <TraderStorefront uid={uid} handle={handle} />;
  const { dealer: d, listings, path } = s;
  return (
    <>
      <JsonLd
        data={[
          dealerLd(d, path),
          breadcrumbLd([{ name: "الرئيسية", path: "/" }, { name: "المعارض", path: "/traders" }, { name: d.name, path }]),
        ]}
      />
      <TraderStorefront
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
      />
    </>
  );
}
