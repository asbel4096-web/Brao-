import { reportRoute } from "@/lib/analytics/report-api";
import { servicesReport } from "@/lib/analytics/reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = reportRoute("services", async ({ daily, country }) => servicesReport({ daily, country }));
