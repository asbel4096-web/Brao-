"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronRight } from "lucide-react";
import { Loading, Message } from "@/components/electronics/ui";
import { Appointments } from "@/components/merchant/appointments";
import { useAuth } from "@/contexts/AuthContext";
import { useAllFeatureFlags } from "@/hooks/features/use-feature-flag";
import { useDashboardOpen } from "@/hooks/merchant/use-dashboard";

/** Where the notification of a new visit leads. Until the dashboard opens, sellers answer in the app. */
export default function AppointmentsPage() {
  const { user, loading } = useAuth();
  const open = useDashboardOpen(), { loaded } = useAllFeatureFlags();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace("/login?redirect=/dealer/appointments");
  }, [loading, user, router]);
  return (
    <section className="container max-w-3xl py-6 sm:py-8" dir="rtl">
      {open && <Link href="/my-store" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300"><ChevronRight size={16} /> متجري</Link>}
      <h1 className="mb-4 text-2xl font-black text-slate-900 dark:text-white">مواعيد الزيارة</h1>
      {user && open ? <Appointments key={user.uid} uid={user.uid} />
        : !user || !loaded ? <Loading />
        : <Message icon={CalendarDays} text="إدارة المواعيد متاحة في تطبيق براتشو" action={<Link href="/download" className="btn-primary">تحميل التطبيق</Link>} />}
    </section>
  );
}
