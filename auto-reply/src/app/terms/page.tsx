"use client";
import { LegalPage } from "@/components/public";
export default function Page() {
  return <LegalPage
    ar={{ title: "شروط الاستخدام", intro: "باستخدام «براتشو للرد التلقائي» توافق على هذه الشروط.", parts: [
      ["الخدمة", "نستقبل تعليقات الصفحات والحسابات المهنية التي تربطها، ونقترح ردوداً أو ننشرها حسب إعداداتك. تعتمد الخدمة على واجهات ميتا الرسمية، وقد تتوقف أو تتغير إذا غيّرتها ميتا."],
      ["مسؤوليتك", ["أن تملك حق إدارة كل حساب تربطه.", "أن تكون معلومات نشاطك وأسعارك صحيحة.", "أن تراجع إعداداتك وقواعدك، فالردود تُنشر باسمك.", "ألا تستخدم الخدمة للإزعاج أو الخداع أو مخالفة سياسات ميتا."]],
      ["الردود الآلية", "نفحص الردود لمنع ذكر أسعار أو أرقام أو روابط غير مؤكدة، لكن لا يوجد نظام بلا أخطاء. يمكنك استخدام الوضع اليدوي أو إيقاف النشر في أي وقت."],
      ["الباقات", "لكل باقة عدد من الحسابات والتعليقات. عند الوصول إلى الحد تُحفظ التعليقات الجديدة دون معالجة. [على صاحب المنصة إضافة الأسعار وطريقة الدفع والاسترجاع.]"],
      ["الإيقاف", "يمكنك التوقف في أي وقت. ويحق لنا إيقاف حساب يخالف هذه الشروط أو سياسات ميتا."],
      ["القانون وحدود المسؤولية", "[على صاحب المنصة إضافة هذا البند بعد مراجعة قانونية.]"],
    ] }}
    en={{ title: "Terms of service", intro: "By using Bratsho Auto Reply you agree to these terms.", parts: [
      ["The service", "We receive comments from the Pages and professional accounts you connect, and suggest or publish replies according to your settings. The service relies on Meta's official interfaces and may stop or change if Meta changes them."],
      ["Your responsibilities", ["You have the right to manage every account you connect.", "Your business information and prices are correct.", "You review your settings and rules: replies are published in your name.", "You do not use the service for spam, deception or anything against Meta's policies."]],
      ["Automatic replies", "Replies are checked to prevent unverified prices, numbers or links, but no system is free of mistakes. You can use manual mode or stop publishing at any time."],
      ["Plans", "Each plan has a number of accounts and comments. After the limit, new comments are stored but not processed. [The platform owner must add prices, payment and refund terms.]"],
      ["Ending", "You can stop at any time. We may suspend an account that breaks these terms or Meta's policies."],
      ["Law and liability", "[The platform owner must add this section after legal review.]"],
    ] }} />;
}
