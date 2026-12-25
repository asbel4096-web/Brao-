"use client";
import Link from "next/link";
import { PublicPage } from "@/components/public";
import { useI18n } from "@/lib/i18n/client";

export default function Home() {
  const { t } = useI18n();
  const talk: [string, string, string][] = [
    [t("شن سعرها؟", "How much is it?"), t("أهلاً بك، السعر والتفاصيل في الإعلان. اتصل بنا لأي سؤال.", "Hello, the price and details are in the listing. Call us with any question."), t("سؤال معروف: رد جاهز، بلا تكلفة.", "Known question: a ready-made reply, at no cost.")],
    [t("تنفع لعائلة من ستة؟", "Would it suit a family of six?"), t("ينتظر موافقتك", "Waits for you"), t("سؤال جديد: يقترح الذكاء الاصطناعي رداً، ويُفحص كل رقم فيه.", "New question: AI suggests a reply, and every number in it is checked.")],
  ];
  return <PublicPage><main>
    <section className="on-blue bg-royal-600 text-white"><div className="mx-auto grid max-w-5xl gap-12 px-5 pb-16 pt-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
      <div><h1 className="!text-4xl !leading-[1.35] lg:!text-5xl lg:!leading-[1.3]">{t("كل تعليق على صفحتك يستحق رداً في وقته", "Every comment on your page deserves a timely answer")}</h1><p className="mt-5 max-w-lg text-lg leading-8">{t("نقرأ تعليقات صفحات فيسبوك وحسابات انستغرام المهنية، ونرد بمعلوماتك المؤكدة فقط. وما لا نعرفه ينتظر موافقتك.", "We read the comments on your Facebook Pages and Instagram professional accounts, and answer with your verified facts only. Anything we are not sure of waits for you.")}</p><Link href="/login" className="mt-8 inline-flex h-12 items-center rounded-lg bg-white px-6 font-medium text-royal-700 hover:bg-royal-50">{t("تسجيل الدخول", "Sign in")}</Link></div>
      <div className="space-y-8">{talk.map(([q, a, n], i) => <div key={q}><p className="w-fit rounded-xl bg-white px-5 py-3 text-lg text-black">{q}</p><div className="thread-reply mt-3"><p className={i ? "w-fit rounded-xl bg-wait-bg px-5 py-3 text-lg text-wait-ink" : "w-fit rounded-xl bg-black px-5 py-3 text-lg"}>{a}</p><p className="mt-1.5 text-sm text-royal-100">{n}</p></div></div>)}</div></div></section>
    <section className="mx-auto max-w-5xl px-5 py-14"><h2 className="!text-2xl">{t("أنت من يقرر", "You decide")}</h2><dl className="mt-6 grid gap-x-10 gap-y-7 md:grid-cols-3">{[[t("يدوي أو مختلط أو تلقائي", "Manual, hybrid or automatic"), t("لكل حساب طريقته، ولكل نوع من التعليقات قراره. الحساب الجديد يبدأ يدوياً.", "Each account works its own way, and each kind of comment has its own setting. New accounts start in manual mode.")], [t("إيقاف فوري", "Stop at once"), t("زر واحد يوقف كل الردود من كل الحسابات.", "One button stops every reply from every account.")], [t("لا أسعار مخترعة", "No invented prices"), t("السعر والرقم والرابط تأتي من بياناتك. إذا كانت المعلومة ناقصة لا يُنشر الرد وحده.", "Prices, numbers and links come from your data. If a fact is missing, the reply is not published on its own.")]].map(([h, p]) => <div key={h}><dt className="text-lg font-semibold">{h}</dt><dd className="mt-1 text-ink-soft">{p}</dd></div>)}</dl></section>
  </main></PublicPage>;
}
