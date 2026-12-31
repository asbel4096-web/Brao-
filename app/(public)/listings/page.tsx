import { ListingCard } from "@/components/listing-card";
import { ListingsSearch } from "@/components/listings-search";
import { pageMetadata } from "@/lib/seo";
import { onSale } from "@/lib/seo-market";
import { groupListings } from "@/lib/seo-server";

export const revalidate = 600;
/** One address for the search page: every filtered address names /listings as its canonical. */
export const metadata = pageMetadata({
  title: "كل الإعلانات: سيارات وقطع غيار وخدمات في ليبيا",
  description: "ابحث في إعلانات السيارات وقطع الغيار والخدمات في ليبيا، وفلتر حسب المدينة والماركة والسعر وسنة الصنع.",
  path: "/listings",
});

export default async function ListingsPage() {
  const [cars, parts] = await Promise.all([groupListings("vehicles"), groupListings("parts")]);
  const rows = onSale([...cars, ...parts]).sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)).slice(0, 24);
  return (
    <ListingsSearch
      firstRows={
        rows.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((l, i) => <ListingCard key={l.id} listing={l} priority={i < 2} />)}
          </div>
        )
      }
    />
  );
}
