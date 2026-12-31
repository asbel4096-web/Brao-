/** قراءة ردّ Clarity Data Export API، ومقارنة الفترات من مجاميع براتشو. بلا Firebase كي تُختبر وحدها. */
import { listingsReport, usersReport, type DailyDoc } from "../analytics/reports";

export interface Share { name: string; sessions: number }
export interface ClaritySnapshot {
  sessions: number | null;
  bots: number | null;
  /** جلسات × صفحات لكل جلسة: Clarity لا يصدّر المشاهدات مباشرة. */
  pageViews: number | null;
  avgSeconds: number | null;
  activeSeconds: number | null;
  pages: Share[];
  devices: Share[];
  sources: Share[];
  /** نسبة الجلسات (0-100) التي ظهرت فيها المشكلة. */
  issues: { deadClicks: number | null; rageClicks: number | null; quickBacks: number | null; scriptErrors: number | null };
}

type Row = Record<string, unknown>;
const TOP = 10;

const number = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** الوثائق تصف حقول Traffic وحدها. الحقول الأخرى تُقرأ بحذر، والمفقود null يُعرض «—» لا صفراً. */
export function parseSnapshot(body: unknown): ClaritySnapshot {
  if (!Array.isArray(body)) throw new Error("unexpected Clarity response");
  const metric = (...names: string[]): Row[] => {
    const wanted = names.map((n) => n.toLowerCase());
    const hit = body.find((m) => m && wanted.includes(String(m.metricName).replace(/\s/g, "").toLowerCase()));
    return Array.isArray(hit?.information) ? hit.information.filter((r: unknown) => r && typeof r === "object") : [];
  };
  const first = (rows: Row[], ...keys: string[]) => {
    for (const key of keys) {
      const n = number(rows[0]?.[key]);
      if (n !== null) return n;
    }
    return null;
  };
  const shares = (rows: Row[], clean = (name: string) => name): Share[] => {
    const sum = new Map<string, number>();
    for (const row of rows) {
      const name = clean(String(row.name ?? row.url ?? row.Url ?? row.URL ?? ""));
      const sessions = number(row.sessionsCount ?? row.visitsCount ?? row.totalSessionCount);
      if (name && sessions !== null) sum.set(name, (sum.get(name) ?? 0) + sessions);
    }
    return [...sum].map(([name, sessions]) => ({ name, sessions })).sort((a, b) => b.sessions - a.sessions).slice(0, TOP);
  };

  const traffic = metric("Traffic");
  const time = metric("EngagementTime");
  const sessions = first(traffic, "totalSessionCount");
  const perSession = first(traffic, "pagesPerSessionPercentage", "PagesPerSessionPercentage");
  const affected = (...names: string[]) => first(metric(...names), "sessionsWithMetricPercentage");
  return {
    sessions,
    bots: first(traffic, "totalBotSessionCount"),
    pageViews: sessions !== null && perSession !== null ? Math.round(sessions * perSession) : null,
    avgSeconds: first(time, "totalTime"),
    activeSeconds: first(time, "activeTime"),
    pages: shares(metric("PopularPages"), pathOf),
    devices: shares(metric("Device")),
    sources: shares(metric("ReferrerUrl", "ReferrerURL"), hostOf),
    issues: {
      deadClicks: affected("DeadClickCount"),
      rageClicks: affected("RageClickCount"),
      quickBacks: affected("QuickbackClick"),
      scriptErrors: affected("ScriptErrorCount"),
    },
  };
}

function pathOf(url: string) {
  try {
    return decodeURI(new URL(url).pathname);
  } catch {
    return url.split("?")[0];
  }
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url.split(/[/?]/)[0];
  }
}

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export interface PeriodTotals {
  /** أيام لها أرقام داخل الفترة. */
  countedDays: number;
  dailyVisitors: number | null;
  impressions: number; opens: number; contacts: number;
  /** فتح الإعلان ÷ ظهوره. */
  openRate: number | null;
  /** تواصل ÷ مشاهدون. */
  contactRate: number | null;
}

export function periodTotals(daily: Record<string, DailyDoc>, days: string[]): PeriodTotals {
  const inside = Object.fromEntries(days.filter((d) => daily[d]).map((d) => [d, daily[d]]));
  const { impressions, opens, contacts, conversion } = listingsReport({ daily: inside, rows: [], country: null }).totals;
  const people = usersReport({ daily: inside, days }).days.filter((d) => d.counted);
  return {
    countedDays: Object.keys(inside).length,
    dailyVisitors: people.length ? Math.round(people.reduce((n, d) => n + d.users + d.guests, 0) / people.length) : null,
    impressions, opens, contacts,
    openRate: impressions ? opens / impressions : null,
    contactRate: conversion,
  };
}

/** التغيّر النسبي، أو null إن كانت إحدى الفترتين ناقصة الأيام فتكون المقارنة مضلّلة. */
export function change(now: number | null, before: number | null, comparable: boolean): number | null {
  return comparable && now !== null && before ? (now - before) / before : null;
}

/** أيام الفترة ثم التي قبلها، بالترتيب. تنتهي أمس: يوم غير مكتمل يظهر كانخفاض كاذب. */
export function twoPeriods(today: string, period: Period): { current: string[]; previous: string[] } {
  const end = Date.parse(`${today}T00:00:00Z`) - 86_400_000;
  const days = Array.from({ length: period * 2 }, (_, i) =>
    new Date(end - (period * 2 - 1 - i) * 86_400_000).toISOString().slice(0, 10));
  return { previous: days.slice(0, period), current: days.slice(period) };
}

export function clarityLinks(projectId: string, days: number) {
  const base = `https://clarity.microsoft.com/projects/view/${encodeURIComponent(projectId)}`;
  const date = `date=${encodeURIComponent(`Last ${days} days`)}`;
  return {
    dashboard: `${base}/dashboard?${date}`,
    recordings: `${base}/impressions?${date}`,
    heatmaps: `${base}/heatmaps?${date}`,
  };
}

export interface BehaviorReport {
  period: Period;
  clarity: { status: "ok"; day: ClaritySnapshot; threeDays: ClaritySnapshot } | { status: "not_configured" | "unauthorized" | "limit" | "error" };
  current: PeriodTotals;
  previous: PeriodTotals;
}
