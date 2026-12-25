"use client";
import { LegalPage } from "@/components/public";
export default function Page() {
  return <LegalPage
    ar={{ title: "سياسة الخصوصية", intro: "تشرح هذه السياسة ما تحفظه خدمة «براتشو للرد التلقائي» عندما يربط نشاط تجاري صفحته على فيسبوك أو حسابه المهني على انستغرام.", parts: [
      ["ما نحفظه عن أصحاب الأنشطة", ["البريد الإلكتروني وصلاحية كل عضو.", "اسم الصفحة أو الحساب ورقمه عند ميتا، ومفتاح الوصول مشفراً.", "معلومات النشاط والقواعد والإعدادات التي تكتبها.", "أعداد الاستهلاك وتكلفة الذكاء الاصطناعي وسجل العمليات المهمة."]],
      ["ما نحفظه عن التعليقات", ["نص التعليق ووقته ورقمه ورقم المنشور.", "نص المنشور ورابطه لفهم السؤال.", "الرد المقترح والرد المنشور."], "لا نحفظ اسم صاحب التعليق ولا رقم حسابه. نحول الرقم إلى رمز مشفر لا يكشفه، ونستخدمه فقط لمنع تكرار الرد على الشخص نفسه."],
      ["لماذا نستخدمها", "لاستقبال التعليقات، واقتراح الردود أو نشرها كما يختار صاحب النشاط، وعرض الأرقام، وحماية الخدمة. لا نبيع البيانات ولا نستخدمها للإعلانات."],
      ["الذكاء الاصطناعي", "إذا فعّله صاحب النشاط، يُرسل نص التعليق ونص المنشور ومعلومات النشاط إلى مزود الذكاء الاصطناعي لصياغة رد. لا نرسل اسم صاحب التعليق ولا رقم حسابه. [على صاحب المنصة ذكر اسم المزود المستخدم هنا.]"],
      ["من يعالج البيانات معنا", ["ميتا: مصدر التعليقات ومكان نشر الردود.", "جوجل فايربيس: تسجيل الدخول وحفظ البيانات.", "فيرسل: تشغيل الموقع.", "مزود الذكاء الاصطناعي، عند تفعيله فقط."]],
      ["كم نحتفظ بها", "تُحذف التعليقات بعد المدة التي يختارها النشاط، من 7 أيام إلى 365 يوماً، والمدة المبدئية 90 يوماً. تُحذف مفاتيح الوصول عند فصل الحساب."],
      ["حقوقك", "يمكنك طلب نسخة من بياناتك أو تصحيحها أو حذفها. طرق الحذف في صفحة «حذف البيانات»."],
      ["التواصل", "[على صاحب المنصة إضافة الاسم القانوني والعنوان وبريد الخصوصية قبل النشر.]"],
    ] }}
    en={{ title: "Privacy policy", intro: "This policy explains what Bratsho Auto Reply stores when a business connects its Facebook Page or Instagram professional account.", parts: [
      ["What we store about businesses", ["Each member's email and role.", "The Page or account name and its Meta ID, and an encrypted access key.", "The business information, rules and settings you write.", "Usage counts, AI cost and a log of important actions."]],
      ["What we store about comments", ["The comment's text, time and ID, and the post's ID.", "The post's text and link, to understand the question.", "The suggested reply and the published reply."], "We do not store the commenter's name or account ID. The ID is turned into a keyed code that does not reveal it, used only to avoid answering the same person repeatedly."],
      ["Why we use it", "To receive comments, suggest or publish replies as the business chooses, show statistics and protect the service. We do not sell data or use it for advertising."],
      ["Artificial intelligence", "If the business turns it on, the comment's text, the post's text and the business information are sent to an AI provider to write a reply. The commenter's name and account ID are not sent. [The platform owner must name the provider here.]"],
      ["Who processes data with us", ["Meta: where comments come from and replies are published.", "Google Firebase: sign-in and storage.", "Vercel: hosting.", "The AI provider, only when it is turned on."]],
      ["How long we keep it", "Comments are deleted after the period the business chooses, from 7 to 365 days; the default is 90 days. Access keys are deleted when an account is disconnected."],
      ["Your rights", "You can ask for a copy of your data, a correction or deletion. The ways to delete are on the Data deletion page."],
      ["Contact", "[The platform owner must add the legal name, address and privacy email before publishing.]"],
    ] }} />;
}
