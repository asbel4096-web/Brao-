"use client";

import Link from "next/link";
import { Truck } from "lucide-react";
import { useDeliveryOpen } from "@/hooks/delivery/use-delivery";
import { newPath, type Draft } from "@/lib/delivery/core";
import { cn } from "@/lib/utils";

/** «اطلب توصيل» beside a listing or a part that can be carried. */
export function DeliveryButton({ draft, className }: { draft: Draft | null; className?: string }) {
  const open = useDeliveryOpen();
  if (!draft || open !== true) return null;
  return <Link href={newPath(draft)} className={cn("btn-secondary w-full", className)}><Truck size={18} className="text-action-600" aria-hidden="true" /> اطلب توصيل</Link>;
}
