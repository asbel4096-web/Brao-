"use client";

/** Delivery for staff: drivers who wait for approval, orders and their problems. `?order=` and `?driver=` open one of them. */
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Truck } from "lucide-react";
import { Chip, Loading, Message } from "@/components/electronics/ui";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { FLAG } from "@/lib/delivery/core";
import { REVIEW_PERMISSION, canRunTrial } from "@/lib/delivery/staff";
import { DriverAudit, Drivers } from "./drivers";
import { OrderAudit } from "./order-audit";
import { Orders } from "./orders";
import { Trials } from "./trials";

const TABS = { drivers: "السائقون", orders: "الطلبات", trial: "حسابات التجربة" };
type Tab = keyof typeof TABS;

export function DeliveryAdmin() {
  const { can, role, loading } = useAdminRole();
  const { flags, loaded } = useAllFeatureFlags();
  const q = useSearchParams(), order = q.get("order"), driver = q.get("driver");
  const [tab, setTab] = useState<Tab>(q.get("tab") === "orders" ? "orders" : "drivers");
  if (loading) return <Loading />;
  if (!can(REVIEW_PERMISSION)) return <Message icon={Truck} text="هذه الصفحة للمراجعين فقط" />;
  if (order) return <OrderAudit key={order} id={order} />;
  if (driver) return <DriverAudit key={driver} uid={driver} />;
  // Once the section is open everybody uses it, so there is nobody to let in.
  const trials = canRunTrial(role) && loaded && flags.get(FLAG)?.enabled !== true;
  const now = tab === "trial" && !trials ? "drivers" : tab;
  return (
    <div className="space-y-5" dir="rtl">
      <h1 className="text-xl font-black text-slate-900 dark:text-white">توصيل براتشو</h1>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(TABS) as Tab[]).filter((t) => t !== "trial" || trials).map((t) => <Chip key={t} selected={now === t} onClick={() => setTab(t)}>{TABS[t]}</Chip>)}
      </div>
      {now === "drivers" ? <Drivers /> : now === "orders" ? <Orders /> : <Trials />}
    </div>
  );
}
