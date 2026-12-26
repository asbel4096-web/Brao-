import { env } from "@/lib/env";
import { json } from "@/lib/security/http";

export const dynamic = "force-dynamic";
/** What the phone app needs before anyone signs in. Every value here is public and also inside the website's own pages. */
export function GET() { return json(env.mobileApp()); }
