"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  listBanners,
  type CampaignView,
  type OrphanView,
} from "@/lib/banners/admin-client";
import { callableErrorText } from "@/lib/callable-error";

/**
 * قائمة البنرات في لوحة الموقع عبر الدالة adminBannerList (بلا المحذوفة).
 * - loading: حتى أول ردّ فقط؛ reload() بعدها يُبقي القائمة الحالية ظاهرة حتى يصل الجديد.
 * - يُهمَل كل ردّ ليس من آخر طلب، ولا تُحدَّث الحالة بعد مغادرة الصفحة.
 * - reload() لا ترمي: الفشل يظهر في error (نص callableErrorText) وتبقى القائمة السابقة.
 */
export function useBannerCampaigns(): {
  campaigns: CampaignView[];
  orphans: OrphanView[];
  loading: boolean;
  error: string | null;
  reload(): Promise<void>;
} {
  const [campaigns, setCampaigns] = useState<CampaignView[]>([]);
  const [orphans, setOrphans] = useState<OrphanView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    const call = ++latest.current;
    const current = () => mounted.current && call === latest.current;
    try {
      const res = await listBanners();
      if (!current()) return;
      setCampaigns(res.campaigns);
      setOrphans(res.orphans);
      setError(null);
    } catch (err) {
      if (!current()) return;
      setError(callableErrorText(err));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { campaigns, orphans, loading, error, reload };
}
