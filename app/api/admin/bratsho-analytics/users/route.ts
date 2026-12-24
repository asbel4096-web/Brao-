import { reportRoute } from "@/lib/analytics/report-api";
import { usersReport } from "@/lib/analytics/reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = reportRoute("users", async ({ daily, days }) => usersReport({ daily, days }));
