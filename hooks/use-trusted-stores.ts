"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { FLAG, openActivities, type Activity } from "@/lib/trusted-stores/core";

/**
 * `open`: null until the flags are read; staff see it before it opens. `offline`: no flag at all could be read.
 * `activities`: those whose own section is open.
 */
export function useTrustedStores(): { open: boolean | null; offline: boolean; activities: Activity[] } {
  const { isAdmin } = useAuth();
  const { flags, loaded } = useAllFeatureFlags();
  return {
    open: loaded ? isAdmin || flags.get(FLAG)?.enabled === true : null,
    offline: loaded && !flags.size,
    activities: loaded ? openActivities((key) => flags.get(key)?.enabled) : [],
  };
}
