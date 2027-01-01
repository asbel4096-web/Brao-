"use client";

import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { Chip, FeedGrid, Message, Retry } from "@/components/electronics/ui";
import { useFeed, useNow } from "@/hooks/electronics/use-electronics";
import type { Order } from "@/lib/delivery/core";
import { DESK, ORDER_TABS, type OrderTab } from "@/lib/delivery/staff";
import { fetchOrders } from "@/lib/delivery/staff-client";
import { OrderTile } from "../home";
import { LIST } from "./drivers";

export function Orders() {
  const [tab, setTab] = useState<OrderTab>("issues");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">{(Object.keys(ORDER_TABS) as OrderTab[]).map((t) => <Chip key={t} selected={tab === t} onClick={() => setTab(t)}>{ORDER_TABS[t]}</Chip>)}</div>
      <OrderList key={tab} tab={tab} />
    </div>
  );
}
function OrderList({ tab }: { tab: OrderTab }) {
  const now = useNow(60_000) ?? 0;
  const feed = useFeed<Order>(`staff delivery orders ${tab}`, (c) => fetchOrders(tab, c), (o) => o.id, () => true);
  return (
    <>
      <Retry onClick={feed.refresh} label="تحديث" />
      <FeedGrid feed={feed} idOf={(o) => o.id} className={LIST} empty={<Message icon={CircleCheck} text={tab === "issues" ? "لا توجد مشاكل مفتوحة" : tab === "late" ? "لا توجد طلبات متأخرة" : "لا توجد طلبات هنا"} />}
        card={(o) => <OrderTile order={o} now={now} href={`${DESK}?order=${encodeURIComponent(o.id)}`} note={o.issue?.open ? [o.issue.urgent && "عاجل", o.issue.text].filter(Boolean).join(": ") : undefined} />} />
    </>
  );
}
