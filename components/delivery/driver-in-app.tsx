import Link from "next/link";
import { Camera, Download, MapPin, ShieldCheck } from "lucide-react";
import { Card, Head } from "./ui";

const STEPS = [
  { icon: ShieldCheck, text: "سجّل مركبتك وأرسل صور الهوية والرخصة والمركبة، فتراجعها الإدارة." },
  { icon: MapPin, text: "اتصل، فتصلك الطلبات القريبة منك. اقبلها أو أرسل عرضك." },
  { icon: Camera, text: "صوّر الغرض عند الاستلام وعند التسليم، واكتب رمز المستلم." },
];

/** Drivers work in the app: it needs the camera and the place of the phone. */
export function DriverInApp() {
  return (
    <>
      <Head title="اعمل سائقاً معنا" />
      <Card>
        <ul className="space-y-4">
          {STEPS.map(({ icon: Icon, text }) => <li key={text} className="flex items-start gap-3 text-sm leading-7 text-slate-800 dark:text-slate-100"><Icon size={22} className="mt-0.5 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" /> {text}</li>)}
        </ul>
        <p className="text-sm font-bold leading-7 text-slate-900 dark:text-white">صفحة السائق في تطبيق براتشو فقط. افتح التطبيق، ثم «توصيل براتشو»، ثم «اعمل سائقاً معنا».</p>
        <Link href="/download" className="btn-primary min-h-12"><Download size={18} aria-hidden="true" /> حمّل التطبيق</Link>
      </Card>
    </>
  );
}
