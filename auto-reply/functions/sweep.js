/** Asks the web app to finish waiting work. Throws when the app did not accept the call, so the failure is visible in the logs. */
async function sweep(url, secret, fetcher = fetch) {
  const target = new URL("/api/auto-reply/process", url);
  if (target.protocol !== "https:" && target.hostname !== "localhost") throw new Error("AUTO_REPLY_URL must use https");
  const r = await fetcher(target, { method: "POST", headers: { Authorization: `Bearer ${secret}` }, redirect: "error", signal: AbortSignal.timeout(58000) });
  if (!r.ok) throw new Error(`Auto reply sweep failed with status ${r.status}`);
  return r.json();
}
module.exports = { sweep };
