import { HomePage } from "@/components/home-page";
import { JsonLd } from "@/components/seo/json-ld";
import { facetRow, LinkRows } from "@/components/seo/links";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, pageMetadata } from "@/lib/seo";
import { brandFacets, cityFacets, onSale, organizationLd, websiteLd } from "@/lib/seo-market";
import { groupListings } from "@/lib/seo-server";

export const revalidate = 600;
export const metadata = pageMetadata({ title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, path: "/" });

export default async function Page() {
  // The home page never fails because of its links.
  const cars = onSale(await groupListings("vehicles").catch(() => []));
  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd()]} />
      <HomePage
        links={
          <div className="container mt-6">
            <LinkRows
              rows={[
                facetRow("سيارات للبيع حسب المدينة", cityFacets(cars), (c) => `/cars/${c.slug}`, (c) => `سيارات في ${c.label}`),
                facetRow("سيارات للبيع حسب الماركة", brandFacets(cars), (b) => `/cars/brand/${b.slug}`, (b) => b.label),
              ]}
            />
          </div>
        }
      />
    </>
  );
}
