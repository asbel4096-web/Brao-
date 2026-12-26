// Made from src/app/{privacy,terms}/page.tsx. Run tool/legal.mjs after changing them.
typedef LegalText = ({String title, String intro, List<(String, List<Object>)> parts});

const legal = <String, LegalText>{
  'privacy_ar': (title: 'سياسة الخصوصية', intro: 'تشرح هذه السياسة ما تحفظه خدمة «براتشو للرد التلقائي» عندما يربط نشاط تجاري صفحته على فيسبوك أو حسابه المهني على انستغرام.', parts: [
    ('ما نحفظه عن أصحاب الأنشطة', [<String>['البريد الإلكتروني وصلاحية كل عضو.', 'اسم الصفحة أو الحساب ورقمه عند ميتا، ومفتاح الوصول مشفراً.', 'معلومات النشاط والقواعد والإعدادات التي تكتبها.', 'أعداد الاستهلاك وتكلفة الذكاء الاصطناعي وسجل العمليات المهمة.']]),
    ('ما نحفظه عن التعليقات', [<String>['نص التعليق ووقته ورقمه ورقم المنشور.', 'نص المنشور ورابطه لفهم السؤال.', 'الرد المقترح والرد المنشور.'], 'لا نحفظ اسم صاحب التعليق ولا رقم حسابه. نحول الرقم إلى رمز مشفر لا يكشفه، ونستخدمه فقط لمنع تكرار الرد على الشخص نفسه.']),
    ('لماذا نستخدمها', ['لاستقبال التعليقات، واقتراح الردود أو نشرها كما يختار صاحب النشاط، وعرض الأرقام، وحماية الخدمة. لا نبيع البيانات ولا نستخدمها للإعلانات.']),
    ('الذكاء الاصطناعي', ['إذا فعّله صاحب النشاط، يُرسل نص التعليق ونص المنشور ومعلومات النشاط إلى مزود الذكاء الاصطناعي لصياغة رد. لا نرسل اسم صاحب التعليق ولا رقم حسابه. [على صاحب المنصة ذكر اسم المزود المستخدم هنا.]']),
    ('من يعالج البيانات معنا', [<String>['ميتا: مصدر التعليقات ومكان نشر الردود.', 'جوجل فايربيس: تسجيل الدخول وحفظ البيانات.', 'فيرسل: تشغيل الموقع.', 'مزود الذكاء الاصطناعي، عند تفعيله فقط.']]),
    ('كم نحتفظ بها', ['تُحذف التعليقات بعد المدة التي يختارها النشاط، من 7 أيام إلى 365 يوماً، والمدة المبدئية 90 يوماً. تُحذف مفاتيح الوصول عند فصل الحساب.']),
    ('حقوقك', ['يمكنك طلب نسخة من بياناتك أو تصحيحها أو حذفها. طرق الحذف في صفحة «حذف البيانات».']),
    ('التواصل', ['[على صاحب المنصة إضافة الاسم القانوني والعنوان وبريد الخصوصية قبل النشر.]']),
  ]),
  'privacy_en': (title: 'Privacy policy', intro: 'This policy explains what Bratsho Auto Reply stores when a business connects its Facebook Page or Instagram professional account.', parts: [
    ('What we store about businesses', [<String>['Each member\'s email and role.', 'The Page or account name and its Meta ID, and an encrypted access key.', 'The business information, rules and settings you write.', 'Usage counts, AI cost and a log of important actions.']]),
    ('What we store about comments', [<String>['The comment\'s text, time and ID, and the post\'s ID.', 'The post\'s text and link, to understand the question.', 'The suggested reply and the published reply.'], 'We do not store the commenter\'s name or account ID. The ID is turned into a keyed code that does not reveal it, used only to avoid answering the same person repeatedly.']),
    ('Why we use it', ['To receive comments, suggest or publish replies as the business chooses, show statistics and protect the service. We do not sell data or use it for advertising.']),
    ('Artificial intelligence', ['If the business turns it on, the comment\'s text, the post\'s text and the business information are sent to an AI provider to write a reply. The commenter\'s name and account ID are not sent. [The platform owner must name the provider here.]']),
    ('Who processes data with us', [<String>['Meta: where comments come from and replies are published.', 'Google Firebase: sign-in and storage.', 'Vercel: hosting.', 'The AI provider, only when it is turned on.']]),
    ('How long we keep it', ['Comments are deleted after the period the business chooses, from 7 to 365 days; the default is 90 days. Access keys are deleted when an account is disconnected.']),
    ('Your rights', ['You can ask for a copy of your data, a correction or deletion. The ways to delete are on the Data deletion page.']),
    ('Contact', ['[The platform owner must add the legal name, address and privacy email before publishing.]']),
  ]),
  'terms_ar': (title: 'شروط الاستخدام', intro: 'باستخدام «براتشو للرد التلقائي» توافق على هذه الشروط.', parts: [
    ('الخدمة', ['نستقبل تعليقات الصفحات والحسابات المهنية التي تربطها، ونقترح ردوداً أو ننشرها حسب إعداداتك. تعتمد الخدمة على واجهات ميتا الرسمية، وقد تتوقف أو تتغير إذا غيّرتها ميتا.']),
    ('مسؤوليتك', [<String>['أن تملك حق إدارة كل حساب تربطه.', 'أن تكون معلومات نشاطك وأسعارك صحيحة.', 'أن تراجع إعداداتك وقواعدك، فالردود تُنشر باسمك.', 'ألا تستخدم الخدمة للإزعاج أو الخداع أو مخالفة سياسات ميتا.']]),
    ('الردود الآلية', ['نفحص الردود لمنع ذكر أسعار أو أرقام أو روابط غير مؤكدة، لكن لا يوجد نظام بلا أخطاء. يمكنك استخدام الوضع اليدوي أو إيقاف النشر في أي وقت.']),
    ('الباقات', ['لكل باقة عدد من الحسابات والتعليقات. عند الوصول إلى الحد تُحفظ التعليقات الجديدة دون معالجة. [على صاحب المنصة إضافة الأسعار وطريقة الدفع والاسترجاع.]']),
    ('الإيقاف', ['يمكنك التوقف في أي وقت. ويحق لنا إيقاف حساب يخالف هذه الشروط أو سياسات ميتا.']),
    ('القانون وحدود المسؤولية', ['[على صاحب المنصة إضافة هذا البند بعد مراجعة قانونية.]']),
  ]),
  'terms_en': (title: 'Terms of service', intro: 'By using Bratsho Auto Reply you agree to these terms.', parts: [
    ('The service', ['We receive comments from the Pages and professional accounts you connect, and suggest or publish replies according to your settings. The service relies on Meta\'s official interfaces and may stop or change if Meta changes them.']),
    ('Your responsibilities', [<String>['You have the right to manage every account you connect.', 'Your business information and prices are correct.', 'You review your settings and rules: replies are published in your name.', 'You do not use the service for spam, deception or anything against Meta\'s policies.']]),
    ('Automatic replies', ['Replies are checked to prevent unverified prices, numbers or links, but no system is free of mistakes. You can use manual mode or stop publishing at any time.']),
    ('Plans', ['Each plan has a number of accounts and comments. After the limit, new comments are stored but not processed. [The platform owner must add prices, payment and refund terms.]']),
    ('Ending', ['You can stop at any time. We may suspend an account that breaks these terms or Meta\'s policies.']),
    ('Law and liability', ['[The platform owner must add this section after legal review.]']),
  ]),
};
