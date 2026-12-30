import Link from "next/link";

export default function StoreNotFound() {
  return (
    <section className="container py-16 sm:py-24" dir="rtl">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <h1 className="text-xl font-black text-slate-900 dark:text-white sm:text-2xl">لم يتم العثور على المعرض</h1>
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          تأكّد من الرابط — قد يكون المعرض غيّر اسمه أو لم يعد متاحاً.
        </p>
        <Link href="/traders" className="btn-primary mt-6 inline-flex">تصفّح المعارض</Link>
      </div>
    </section>
  );
}
