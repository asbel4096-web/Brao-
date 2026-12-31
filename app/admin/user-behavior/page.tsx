"use client";

import { UserBehaviorPanel } from "@/components/admin/user-behavior/panel";
import { useAdminRole } from "@/hooks/admin/use-admin-role";

export default function UserBehaviorPage() {
  const { can } = useAdminRole();
  if (!can("analytics.view")) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
        ليس لديك صلاحية عرض التحليلات.
      </div>
    );
  }
  return <UserBehaviorPanel />;
}
