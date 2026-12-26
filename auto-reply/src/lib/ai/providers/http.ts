import "server-only";

export class AiError extends Error {}

export async function postJson<T>(url: string, headers: Record<string, string>, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(20000) });
  } catch { throw new AiError("The AI provider did not answer"); }
  if (!res.ok) {
    // Only the error's type: the message may repeat what was sent.
    const type = await res.json().then((d: { error?: { type?: unknown } }) => d.error?.type).catch(() => null);
    throw new AiError(`The AI provider answered ${res.status}${typeof type === "string" && /^[a-z_]{1,60}$/.test(type) ? ` ${type}` : ""}`);
  }
  try { return (await res.json()) as T; } catch { throw new AiError("Unreadable answer from the AI provider"); }
}
