import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { getDoc } from "@/lib/firebase/admin";
import { ConfigError, env } from "@/lib/env";
import { log } from "@/lib/services/log";
import { allow } from "./rate-limit";
import { atLeast, fromApp, getActor, roleIn, type Actor } from "./session";
import type { Role } from "@/types";

export class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

const MAX_BODY = 64 * 1024;

/** Changes are accepted only from our own pages, or from the phone app, which proves itself with a token instead of a cookie. */
export function checkOrigin(req: NextRequest) {
  if (fromApp(req)) return;
  const origin = req.headers.get("origin");
  if (!origin) throw new HttpError(403, "bad_origin");
  if (origin !== new URL(env.baseUrl()).origin) throw new HttpError(403, "bad_origin");
}

type Ctx<B> = { req: NextRequest; params: Record<string, string>; actor: Actor; tenantId: string; role: Role; body: B };
type Options<S extends z.ZodType> = {
  /** minimum role inside the tenant in the URL; "platform" = platform administrators only; "signed_in" = any user */
  access: Role | "platform" | "signed_in";
  body?: S;
  perMinute?: number;
};

export function route<S extends z.ZodType = z.ZodType<undefined>>(o: Options<S>, handler: (c: Ctx<z.infer<S>>) => Promise<unknown>) {
  return async (req: NextRequest, seg: { params: Promise<Record<string, string>> }) => {
    try {
      const params = (await seg.params) ?? {};
      const write = req.method !== "GET";
      if (write) checkOrigin(req);
      const actor = await getActor(req);
      if (!actor) throw new HttpError(401, "signed_out");

      let role: Role = actor.superAdmin ? "super_admin" : "viewer";
      const tenantId = params.tenantId ?? "";
      if (o.access === "platform") {
        if (!actor.superAdmin) throw new HttpError(403, "forbidden");
      } else if (o.access !== "signed_in") {
        // 404 rather than 403: another tenant's existence is not revealed.
        const r = /^[A-Za-z0-9-]{3,40}$/.test(tenantId) ? await roleIn(actor, tenantId) : null;
        if (!r || !(await getDoc("tenants", tenantId))) throw new HttpError(404, "not_found");
        if (!atLeast(r, o.access)) throw new HttpError(403, "forbidden");
        role = r;
      }
      if (write && !(await allow(`api:${o.perMinute ? req.method + req.nextUrl.pathname : "any"}:${actor.uid}`, o.perMinute ?? 60))) throw new HttpError(429, "too_many_requests");

      let body: unknown;
      if (o.body) {
        const text = await req.text();
        if (text.length > MAX_BODY) throw new HttpError(413, "too_large");
        let parsed: unknown;
        try { parsed = JSON.parse(text || "{}"); } catch { throw new HttpError(400, "bad_json"); }
        const r = o.body.safeParse(parsed);
        if (!r.success) return json({ error: "invalid_input", fields: r.error.issues.map((i) => i.path.join(".")) }, 400);
        body = r.data;
      }
      const out = await handler({ req, params, actor, tenantId, role, body: body as z.infer<S> });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) { return failure(e, req); }
  };
}

/** gRPC codes of a database that is over its quota, unreachable or too slow. */
const busy = (e: unknown) => [4, 8, 14].includes((e as { code?: unknown } | null)?.code as number);

export function failure(e: unknown, req: NextRequest) {
  if (e instanceof HttpError) return json({ error: e.code }, e.status);
  log.error("request_failed", { path: req.nextUrl.pathname, error: e });
  if (busy(e)) return json({ error: "busy" }, 503);
  // Details stay in the server log.
  return json({ error: e instanceof ConfigError ? "not_configured" : "server_error" }, e instanceof ConfigError ? 503 : 500);
}
