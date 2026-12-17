/**
 * Wallet Task 9 (2026-12-17, Q7): the website's money routes are thin proxies to the Cloud
 * Functions callables, so Functions is the only money backend (one ledger, one daily counter).
 *
 * The caller's Firebase ID token is forwarded unchanged (never re-minted): the callable verifies
 * it, and the staff gates read its `auth_time` (recent sign-in).
 *
 * Pure module (no "@/" imports, no Admin SDK) so the proxy tests can load it directly.
 */

export interface FunctionResult {
  /** 200 on success, else the HTTP status mapped from the callable error. */
  status: number;
  /** The callable's `result` on success; `{ok: false, error, code}` on failure. */
  body: unknown;
}

/** Callable error status (protocol form, e.g. "INVALID_ARGUMENT") -> HTTP status. Anything else is 500 (R40: not-found is 404). */
const HTTP_BY_CODE: Record<string, number> = {
  UNAUTHENTICATED: 401,
  PERMISSION_DENIED: 403,
  INVALID_ARGUMENT: 400,
  FAILED_PRECONDITION: 409,
  RESOURCE_EXHAUSTED: 429,
  ALREADY_EXISTS: 409,
  NOT_FOUND: 404,
};

export function httpStatusForCode(code: string): number {
  return HTTP_BY_CODE[code] ?? 500;
}

const GENERIC_ERROR = "تعذّر تنفيذ العملية، حاول مجدداً";
/**
 * Task 9c: the callable may still have run (and moved money) when the wait ends, so the user is told
 * to check the result first. A retry with the same idempotency key is safe; one without a key is not.
 */
export const TIMEOUT_ERROR = "انتهت مهلة الطلب، تحقّق من النتيجة قبل إعادة المحاولة";
/** How long a proxy waits for the callable (below the routes' maxDuration of 30 s). */
export const CALL_TIMEOUT_MS = 25_000;
const SIGN_IN_ERROR = "يجب تسجيل الدخول";
const ARABIC = /[؀-ۿ]/;

/** The callable's message, unless it is a framework/English one (e.g. "INTERNAL", "Unauthenticated"). */
function userMessage(message: unknown, status: number): string {
  if (typeof message === "string" && ARABIC.test(message)) return message;
  if (status === 401) return SIGN_IN_ERROR;
  if (status === 500) return GENERIC_ERROR;
  return typeof message === "string" && message.trim() ? message : GENERIC_ERROR;
}

function errorResult(status: number, code: string, message: unknown): FunctionResult {
  return { status, body: { ok: false, error: userMessage(message, status), code } };
}

const isTimeout = (e: unknown): boolean =>
  (e as { name?: string } | null)?.name === "TimeoutError" || (e as { name?: string } | null)?.name === "AbortError";

const timeoutResult = (): FunctionResult =>
  ({ status: 504, body: { ok: false, error: TIMEOUT_ERROR, code: "deadline-exceeded" } });

/**
 * `process.env.FUNCTIONS_BASE_URL` (the emulator in tests), else the production callables of the
 * website's Firebase project (us-central1).
 */
function functionsBaseUrl(): string | null {
  const explicit = (process.env.FUNCTIONS_BASE_URL || "").trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_ADMIN_PROJECT_ID;
  return projectId ? `https://us-central1-${projectId}.cloudfunctions.net` : null;
}

/** POSTs `{data}` to the callable `name` with the caller's ID token. Never throws. */
export async function callWalletFunction(name: string, idToken: string, data: unknown): Promise<FunctionResult> {
  const base = functionsBaseUrl();
  if (!base) return errorResult(500, "internal", null);

  let res: Response;
  try {
    res = await fetch(`${base}/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ data: data ?? null }),
      cache: "no-store",
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch (e) {
    if (isTimeout(e)) return timeoutResult();
    return errorResult(500, "unavailable", null);
  }

  let json: any = null;
  try {
    json = await res.json();
  } catch (e) {
    if (isTimeout(e)) return timeoutResult();
    json = null;
  }
  if (res.ok && json && typeof json === "object" && "result" in json) {
    return { status: 200, body: json.result };
  }
  const code = typeof json?.error?.status === "string" ? json.error.status : "";
  return errorResult(httpStatusForCode(code), code.toLowerCase().replace(/_/g, "-") || "internal", json?.error?.message);
}

/** The bearer token of the request, or null. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : "";
  return token || null;
}

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;
export const INVALID_IDEMPOTENCY_KEY = "مفتاح العملية غير صالح";

/**
 * The client key from the `Idempotency-Key` header or `body.idempotencyKey` (Phase 0 contract):
 * `null` when absent, `false` when present but malformed (the route answers 400).
 */
export function idempotencyKeyOf(request: Request, body: unknown): string | null | false {
  const fromHeader = request.headers.get("idempotency-key");
  const fromBody = body && typeof body === "object" ? (body as Record<string, unknown>).idempotencyKey : undefined;
  const raw = fromHeader ?? fromBody;
  if (raw === undefined || raw === null || raw === "") return null;
  return typeof raw === "string" && IDEMPOTENCY_KEY_RE.test(raw) ? raw : false;
}

/**
 * The uid inside an ID token. Only for a token the callable has ALREADY accepted in this request
 * (it verified the signature): used to attribute the admin log, never to authorise anything.
 */
export function uidOfAcceptedToken(idToken: string): string | null {
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1] || "", "base64").toString("utf8"));
    const uid = payload?.user_id ?? payload?.sub;
    return typeof uid === "string" && uid ? uid : null;
  } catch {
    return null;
  }
}
