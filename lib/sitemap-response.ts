/** Sitemap answers: kept an hour at the edge. A failed read is a 503, so search engines keep what they know and retry. */
export async function xmlResponse(build: () => Promise<string | null>): Promise<Response> {
  try {
    const body = await build();
    if (body === null) return new Response("Not found", { status: 404 });
    return new Response(body, {
      headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (e) {
    console.error("[sitemap]", (e as Error).message);
    return new Response("Temporarily unavailable", { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  }
}
