import { reportRoute } from "@/lib/analytics/report-api";
import { listingsReport, type ListingRow } from "@/lib/analytics/reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// سقف القراءات لكل طلب: نحو 1800 وثيقة لأطول مدى.
const ROWS = 1200;

export const GET = reportRoute("listings", async ({ fs, days, country, daily }) => {
  const perDay = Math.max(20, Math.floor(ROWS / days.length));
  // Indexes (day, uniques desc) and (country, day, uniques desc) — firestore.indexes.json in bratsho-app.
  const pages = await Promise.all(days.map((day) => {
    let q = fs.collection("analytics_listings").where("day", "==", day);
    if (country) q = q.where("country", "==", country);
    return q.orderBy("uniques", "desc").limit(perDay)
      .select("listingId", "day", "impressions", "opens", "uniques", "contacts").get();
  }));
  const report = listingsReport({ daily, country, rows: pages.flatMap((p) => p.docs.map((d) => d.data() as ListingRow)) });
  const docs = report.top.length
    ? await fs.getAll(...report.top.map((t) => fs.doc(`listings/${t.listingId}`)), { fieldMask: ["title"] })
    : [];
  const titles = new Map(docs.map((d) => [d.id, d.get("title") as string | undefined]));
  return {
    ...report,
    top: report.top.map((t) => ({ ...t, title: titles.get(t.listingId) ?? null })),
    // أيام فيها إعلانات أكثر من السقف: الترتيب تقريبي.
    approximate: days.length > 1 && pages.some((p) => p.size === perDay),
  };
});
