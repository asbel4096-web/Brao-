"use client";
import { LegalPage } from "@/components/public";
import { Notice } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function DeletionPage({ code, status }: { code: string | null; status: string | null }) {
  const { t } = useI18n();
  return <LegalPage
    ar={{ title: "حذف البيانات وفصل الحسابات", intro: "يمكنك فصل حساباتك وحذف بياناتك في أي وقت، بإحدى هذه الطرق.", parts: [
      ["من لوحة التحكم", ["لفصل حساب واحد: افتح «الحسابات المتصلة» واضغط «فصل». يتوقف الرد ويُحذف مفتاح الوصول فوراً. اختر أيضاً حذف التعليقات إذا أردت.", "لحذف كل شيء: يفتح مالك النشاط صفحة «الأمان» ثم «حذف كل البيانات»."]],
      ["من فيسبوك", ["افتح الإعدادات، ثم «التطبيقات ومواقع الويب» أو «تكاملات الأعمال».", "اختر التطبيق ثم «إزالة».", "اطلب حذف البيانات عند الإزالة. يصلك رمز تتابع به الطلب في هذه الصفحة."]],
      ["من انستغرام", ["افتح الإعدادات، ثم «أذونات موقع الويب»، ثم «التطبيقات ومواقع الويب».", "أزل التطبيق من القائمة النشطة."]],
      ["ما الذي يُحذف", "مفاتيح الوصول، والحسابات المتصلة، والتعليقات المحفوظة، والردود المقترحة، وبيانات المنشورات.", "يبقى رقم الطلب وحالته، وأعداد الاستهلاك الشهرية دون نصوص. الردود المنشورة تبقى على فيسبوك وانستغرام، ويمكنك حذفها من هناك."],
      ["إذا كتبت تعليقاً على صفحة تستخدم الخدمة", "لا نحفظ اسمك ولا رقم حسابك. احذف تعليقك من فيسبوك أو انستغرام، وعندما تبلغنا ميتا نمسح نصه من عندنا. ويمكنك أيضاً مراسلة صاحب الصفحة."],
    ] }}
    en={{ title: "Delete your data and disconnect accounts", intro: "You can disconnect your accounts and delete your data at any time, in any of these ways.", parts: [
      ["From the dashboard", ["To disconnect one account: open Connected accounts and choose Disconnect. Replies stop and the access key is deleted at once. You can also choose to delete its comments.", "To delete everything: the business owner opens Security, then Delete all data."]],
      ["From Facebook", ["Open Settings, then Apps and Websites or Business Integrations.", "Choose the app, then Remove.", "Ask for your data to be deleted. You receive a code to follow the request on this page."]],
      ["From Instagram", ["Open Settings, then Website permissions, then Apps and websites.", "Remove the app from the active list."]],
      ["What is deleted", "Access keys, connected accounts, stored comments, suggested replies and post details.", "The request code and its status are kept, along with monthly usage counts that contain no text. Published replies stay on Facebook and Instagram, where you can delete them."],
      ["If you commented on a page that uses this service", "We do not store your name or account ID. Delete your comment on Facebook or Instagram; when Meta tells us, we erase its text here. You can also write to the page's owner."],
    ] }}>
    {code && (status ? <Notice tone={status === "completed" ? "ok" : "wait"}>{status === "completed" ? t(`اكتمل حذف بيانات الطلب ${code}.`, `The data for request ${code} has been deleted.`) : t(`الطلب ${code} قيد التنفيذ.`, `Request ${code} is in progress.`)}</Notice> : <Notice tone="bad">{t("لم نجد طلباً بهذا الرمز. تأكد من نسخه كاملاً.", "No request was found for this code. Check that you copied all of it.")}</Notice>)}
  </LegalPage>;
}
