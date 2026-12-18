"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { AdminTableSkeleton } from "@/components/admin/ui/admin-loading";
import {
  MONEY_STAFF_ONLY,
  SUPER_ADMIN_ONLY,
  canEditWalletConfig,
  canManageMoney,
} from "@/lib/wallet/admin-finance";

/**
 * Wallet Task 10b: the financial pages are for money staff with an explicit role (super_admin,
 * admin). A legacy admin with no role and every other staff role see «لطاقم المال فقط» and nothing
 * is loaded. `superAdminOnly` narrows it to super_admin (wallet settings). The callables enforce the
 * same gate on the server.
 */
export function FinanceGate({
  children,
  superAdminOnly = false,
}: {
  children: ReactNode;
  superAdminOnly?: boolean;
}) {
  const { profile, loading } = useAuth();
  if (loading) return <AdminTableSkeleton rows={3} />;
  const allowed = superAdminOnly ? canEditWalletConfig(profile) : canManageMoney(profile);
  if (!allowed) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
        {superAdminOnly && canManageMoney(profile) ? SUPER_ADMIN_ONLY : MONEY_STAFF_ONLY}
      </div>
    );
  }
  return <>{children}</>;
}
