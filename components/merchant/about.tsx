"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Clock3, CreditCard, ExternalLink, Globe, Info, LogIn, MapPin, MessageCircle, Phone, Store as StoreIcon, type LucideIcon } from "lucide-react";
import { ContactRow, GalleryTab } from "@/components/trader/trader-tabs";
import { useAuth } from "@/contexts/AuthContext";
import { DAYS, DAY_LABELS, openState, openText, paymentLabel, tripoliDay, type Hours, type Merchant } from "@/lib/merchant/core";
import { trackStoreEvent } from "@/lib/storefront/client";
import type { UserProfile } from "@/lib/types";
import { normalizeLibyanPhone } from "@/lib/utils";

const SOCIAL_LABELS: Record<string, string> = { facebook: "فيسبوك", instagram: "إنستغرام", tiktok: "تيك توك", website: "الموقع الإلكتروني" };

const Card = ({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) => (
  <section className="card min-w-0 p-4 sm:p-5">
    <h2 className="mb-3 flex items-center gap-2 font-black text-slate-950 dark:text-white"><Icon size={18} className="text-brand-700 dark:text-brand-300" aria-hidden="true" /> {title}</h2>
    {children}
  </section>
);

function HoursList({ hours, today }: { hours: Hours; today: string | null }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {DAYS.filter((d) => hours[d]).map((d) => {
        const h = hours[d];
        return (
          <li key={d} className={`flex justify-between gap-3 rounded-xl px-3 py-2 ${d === today ? "bg-brand-50 font-black dark:bg-brand-900/40" : "bg-slate-50 dark:bg-slate-800/60"}`}>
            <span className="text-slate-800 dark:text-slate-100">{DAY_LABELS[d]}</span>
            {"open" in h ? <span dir="ltr" className="text-slate-600 dark:text-slate-300">{h.open === h.close ? "24h" : `${h.open} – ${h.close}`}</span>
              : <span className="text-slate-500 dark:text-slate-400">مغلق</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** `now`: null until the page runs in the browser. */
export function About({ merchant: m, profile, now }: { merchant: Merchant; profile: UserProfile | null; now: number | null }) {
  const { user } = useAuth();
  const at = now === null ? null : new Date(now), today = at && m.countryCode === "LY" ? tripoliDay(at) : null;
  const status = (hours: Hours | null) => (at && today ? openText(openState(hours, m.countryCode, at), today) : null);
  const contacts = (phone: string, whatsapp: string) => (
    <>
      {phone && <div onClick={() => trackStoreEvent(m.uid, "call")}><ContactRow icon={<Phone size={16} />} label="اتصال" value={phone} href={`tel:${phone}`} dir="ltr" /></div>}
      {whatsapp && (
        <div onClick={() => trackStoreEvent(m.uid, "whatsapp")}>
          <ContactRow icon={<MessageCircle size={16} />} label="واتساب" value={whatsapp} href={`https://wa.me/${normalizeLibyanPhone(whatsapp)}`} external dir="ltr" />
        </div>
      )}
    </>
  );
  const gallery = (profile as { dealerGallery?: unknown } | null)?.dealerGallery;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {m.bio && <Card icon={Info} title="نبذة"><p className="whitespace-pre-line break-words text-sm leading-7 text-slate-700 dark:text-slate-200">{m.bio}</p></Card>}
      <Card icon={Phone} title="التواصل">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200"><MapPin size={16} aria-hidden="true" /> {m.city}</p>
          {contacts(m.phone, m.whatsapp)}
          {!user && (
            <Link href={`/login?redirect=${encodeURIComponent(`/traders/${m.uid}`)}`} className="btn-secondary w-full"><LogIn size={16} /> سجّل الدخول لعرض أرقام التواصل</Link>
          )}
        </div>
      </Card>
      {m.hours && <Card icon={Clock3} title="ساعات العمل"><HoursList hours={m.hours} today={today} /></Card>}
      {m.paymentMethods.length > 0 && (
        <Card icon={CreditCard} title="طرق الدفع في المتجر">
          <ul className="flex flex-wrap gap-2">
            {m.paymentMethods.map((p) => <li key={p} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{paymentLabel(p)}</li>)}
          </ul>
        </Card>
      )}
      {Object.keys(m.social).length > 0 && (
        <Card icon={Globe} title="الروابط">
          <ul className="space-y-2">
            {Object.entries(m.social).map(([k, url]) => (
              <li key={k}>
                <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">
                  {SOCIAL_LABELS[k] ?? k} <ExternalLink size={14} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {m.branches.map((b) => (
        <Card key={b.id || b.name} icon={StoreIcon} title={b.name}>
          <div className="space-y-2 text-sm">
            <p className="break-words font-bold text-slate-700 dark:text-slate-200">{[b.city, b.address].filter(Boolean).join("، ")}</p>
            {status(b.hours) && <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{status(b.hours)}</p>}
            {b.location && (
              <ContactRow icon={<MapPin size={16} />} label="الموقع" value="فتح الخريطة" external
                href={`https://www.google.com/maps/search/?api=1&query=${b.location.lat},${b.location.lng}`} />
            )}
            {contacts(b.phone, b.whatsapp)}
            {b.hours && <details><summary className="min-h-11 cursor-pointer py-2 font-bold text-brand-700 dark:text-brand-300">ساعات عمل الفرع</summary><HoursList hours={b.hours} today={today} /></details>}
          </div>
        </Card>
      ))}
      {profile && Array.isArray(gallery) && gallery.length > 0 && <div className="md:col-span-2"><Card icon={StoreIcon} title="معرض الصور"><GalleryTab profile={profile} /></Card></div>}
    </div>
  );
}
