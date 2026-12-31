import { parseSnapshot, type BehaviorReport } from "./report";

const URL_BASE = "https://www.clarity.ms/export-data/api/v1/project-live-insights";
/** حد Clarity 10 طلبات يومياً للمشروع. طلبان كل 6 ساعات = 8 كحد أقصى. */
const FRESH_SECONDS = 6 * 60 * 60;
const RETRY_MS = 15 * 60_000;

class ClarityError extends Error {
  constructor(readonly status: "unauthorized" | "limit" | "error") {
    super(`clarity ${status}`);
  }
}

let failure: { at: number; status: ClarityError["status"] } | null = null;

async function insights(token: string, days: 1 | 3) {
  // ذاكرة Next المشتركة بين نسخ الخادم؛ ذاكرة النسخة وحدها لا تحمي الحد اليومي.
  const response = await fetch(`${URL_BASE}?numOfDays=${days}`, {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    next: { revalidate: FRESH_SECONDS },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401 || response.status === 403) throw new ClarityError("unauthorized");
  if (response.status === 429) throw new ClarityError("limit");
  if (!response.ok) throw new ClarityError("error");
  return parseSnapshot(await response.json());
}

/** للخادم فقط. الرمز لا يصل إلى المتصفح ولا إلى السجلات. */
export async function claritySnapshots(): Promise<BehaviorReport["clarity"]> {
  const token = process.env.CLARITY_API_TOKEN?.trim();
  if (!token) return { status: "not_configured" };
  if (failure && Date.now() - failure.at < RETRY_MS) return { status: failure.status };
  try {
    const [day, threeDays] = await Promise.all([insights(token, 1), insights(token, 3)]);
    failure = null;
    return { status: "ok", day, threeDays };
  } catch (error) {
    failure = { at: Date.now(), status: error instanceof ClarityError ? error.status : "error" };
    console.error("clarity export", failure.status);
    return { status: failure.status };
  }
}
