import { test } from "node:test";
import assert from "node:assert/strict";
import { categories } from "../../lib/categories";
import { GUIDES } from "../../lib/guides";
import type { PublicListing } from "../../lib/public-listing";
import { citySlugToAr, pageMetadata, resolveSiteUrl, SEO_CITIES, SITE_URL } from "../../lib/seo";
import * as m from "../../lib/seo-market";

const car = (o: object = {}) => ({
  id: "a", title: "كيا ريو", category: "سيارات", city: "طرابلس", brand: "kia", model: "Rio", year: 2015, price: 25000,
  images: ["https://x/1.jpg"], updatedAtMs: 1000, createdAtMs: 500, ...o,
}) as unknown as PublicListing;

test("the site address is never a preview domain", () => {
  for (const v of [undefined, "", "https://brao-chi.vercel.app", "https://bratshocar.com/"]) assert.equal(resolveSiteUrl(v), "https://www.bratshocar.com");
  assert.equal(resolveSiteUrl("https://staging.example.com/"), "https://staging.example.com");
});

test("page tags: one brand name in the title, absolute canonical, short description", () => {
  const p = pageMetadata({ title: "سيارات", description: "و ".repeat(300), path: "/cars", index: false });
  assert.equal(p.title.absolute, "سيارات | براتشو كار");
  assert.equal(p.alternates.canonical, `${SITE_URL}/cars`);
  assert.ok(p.description.length <= 160);
  assert.deepEqual((p as any).robots, { index: false, follow: true });
  assert.equal(pageMetadata({ title: "براتشو كار | x", description: "", path: "/" }).title.absolute, "براتشو كار | x");
});

test("cities are unique and known", () => {
  assert.equal(new Set(SEO_CITIES.map((c) => c.slug)).size, SEO_CITIES.length);
  assert.equal(citySlugToAr("tripoli"), "طرابلس");
  assert.equal(citySlugToAr("atlantis"), null);
});

test("every category is in exactly one sitemap and each query fits Firestore", () => {
  const all = Object.values(m.SITEMAP_CATEGORIES);
  for (const c of categories) assert.equal(all.filter((v) => v.includes(c.name)).length, 1, c.slug);
  for (const v of [...all, ...Object.values(m.PAGE_CATEGORIES)]) assert.ok(v.length > 0 && v.length <= 30);
});

test("only pages with enough unsold listings are offered", () => {
  const vehicles = [car(), car({ id: "b" }), car({ id: "c", updatedAtMs: 9000 }), car({ id: "d", city: "الخمس", brand: "Toyota", year: 2010 }), car({ id: "e", city: "الخمس", sold: true })];
  const paths = m.indexableLandingPaths({ vehicles, parts: [car()], services: [] });
  assert.deepEqual(paths.map((p) => p.path).sort(), ["/cars", "/cars/brand/kia", "/cars/brand/kia/rio", "/cars/tripoli", "/cars/year/2015"]);
  assert.equal(paths[0].lastmod, 9000);
});

test("product data only for a real offer", () => {
  const p = m.productLd(car({ brand: "kia" })) as any;
  assert.equal(p.offers.priceCurrency, "LYD");
  assert.equal(p.offers.price, 25000);
  assert.equal(p.offers.availability, "https://schema.org/InStock");
  assert.ok(!("aggregateRating" in p) && !("review" in p));
  assert.equal((m.productLd(car({ sold: true })) as any).offers.availability, "https://schema.org/SoldOut");
  for (const o of [{ price: 0 }, { images: [] }, { category: "ميكانيكي متنقل" }, { currency: "USD" }]) assert.equal(m.productLd(car(o)), null);
});

test("seller text cannot close the script tag", () => {
  const s = m.ldJson(m.productLd(car({ title: "</script><script>alert(1)</script>" }))!);
  assert.ok(!s.includes("<"));
  assert.equal(JSON.parse(s).name, "</script><script>alert(1)</script>");
});

test("dealer data only for a verified dealer with a city, and no contact details", () => {
  const d = { uid: "u", name: "معرض", city: "طرابلس", bio: "", image: "", cover: "", username: "", verifiedDealer: true, workingHours: null, followersCount: 0, averageRating: 5, listingsCount: 1 };
  const ld = m.dealerLd(d, "/@x") as any;
  assert.equal(ld["@type"], "AutoDealer");
  assert.ok(!("telephone" in ld) && !("aggregateRating" in ld));
  assert.equal(m.dealerLd({ ...d, verifiedDealer: false }, "/x"), null);
  assert.equal(m.dealerLd({ ...d, city: "" }, "/x"), null);
});

test("sitemap xml: escaped, https, unique, dated", () => {
  const x = m.urlsetXml([{ path: "/" }, { path: "/a&b", lastmod: 0 }, { path: "/c", lastmod: 1000 }, { path: "/c" }]);
  assert.equal(x.match(/<url>/g)!.length, 3);
  assert.ok(x.includes(`<loc>${SITE_URL}</loc>`) && x.includes("/a&amp;b") && x.includes("<lastmod>1970-01-01T00:00:01.000Z</lastmod>"));
  assert.ok(m.sitemapIndexXml([{ path: "/sitemaps/static.xml" }]).includes("<sitemapindex"));
});

test("sitemap names", () => {
  assert.deepEqual(m.parseSitemapName("vehicles-2.xml"), { group: "vehicles", page: 2 });
  assert.deepEqual(m.parseSitemapName("static.xml"), { group: "static", page: 1 });
  assert.deepEqual(m.parseSitemapName("electronics.xml"), { group: "electronics", page: 1 });
  assert.deepEqual(m.parseSitemapName("parts-stores.xml"), { group: "parts-stores", page: 1 });
  assert.deepEqual(m.parseSitemapName("parts-1.xml"), { group: "parts", page: 1 });
  for (const n of ["vehicles.xml", "vehicles-0.xml", "static-1.xml", "x.xml", "vehicles-1", "../static.xml"]) assert.equal(m.parseSitemapName(n), null, n);
});

test("guides: unique, dated, with working internal links and no prices", () => {
  assert.equal(new Set(GUIDES.map((g) => g.slug)).size, GUIDES.length);
  for (const g of GUIDES) {
    assert.ok(Date.parse(g.updated) > 0 && g.sections.length >= 4 && g.description.length <= 160, g.slug);
    assert.ok(!/\d+\s*(د\.ل|دينار)/.test(JSON.stringify(g)), g.slug);
    for (const l of g.links) assert.ok(/^\/(cars|spare-parts|car-services)(\/tripoli)?$/.test(l.href) || GUIDES.some((x) => l.href === `/guides/${x.slug}`), l.href);
  }
});

test("merchants: the kind of business, the shown items, no phone number and no rating", () => {
  const merchant = { uid: "u", name: "متجر النور", bio: "", logo: null, cover: null, city: "طرابلس", countryCode: "LY", phone: "0912345678", whatsapp: "0912345678" };
  const items = [{ name: "كيا ريو", path: "/listings/a", image: "https://x/1.jpg" }];
  const kinds = { car_dealership: "AutoDealer", real_estate_office: "RealEstateAgent", electronics_store: "ElectronicsStore", spare_parts_store: "AutoPartsStore",
    services_business: "LocalBusiness", general_store: "LocalBusiness", unknown: "LocalBusiness" };
  for (const [type, kind] of Object.entries(kinds)) assert.equal((m.merchantLd({ ...merchant, type } as any, "/@x", items)[0] as any)["@type"], kind, type);
  const [store, list] = m.merchantLd({ ...merchant, type: "general_store" } as any, "/@x", items) as any[];
  assert.equal(store.url, `${SITE_URL}/@x`);
  assert.ok(!("telephone" in store) && !("aggregateRating" in store) && !/09\d{8}/.test(JSON.stringify([store, list])));
  assert.equal(list["@type"], "ItemList");
  assert.deepEqual(list.itemListElement, [{ "@type": "ListItem", position: 1, name: "كيا ريو", url: `${SITE_URL}/listings/a` }]);
  assert.equal(m.merchantLd({ ...merchant, type: "general_store" } as any, "/@x", []).length, 1);
});

test("merchants: offered to search engines only with something a guest can see", () => {
  const merchant = { name: "متجر النور", type: "general_store", bio: "", logo: null, cover: "https://x/c.jpg", city: "طرابلس" } as any;
  const one = m.merchantMeta(merchant, "/@x", 1), none = m.merchantMeta(merchant, "/@x", 0);
  assert.equal(one.title, "متجر النور - متجر متعدد الأقسام في طرابلس");
  assert.deepEqual([one.index, none.index, one.path, one.image], [true, false, "/@x", "https://x/c.jpg"]);
  assert.ok(one.description.includes("متجر النور"));
});
