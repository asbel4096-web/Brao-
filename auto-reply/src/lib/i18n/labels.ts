import type { AccountStatus, ApprovalStatus, DecisionSource, Intent, Mode, Platform, Policy, PostKind, ProcessingStatus, Role, SubscriptionStatus, TemplateKey } from "@/types";

type L = { ar: string; en: string };
const l = (ar: string, en: string): L => ({ ar, en });

export const intentL: Record<Intent, L> = {
  price_inquiry: l("سؤال عن السعر", "Price question"), availability_inquiry: l("سؤال عن التوفر", "Availability question"), location_inquiry: l("سؤال عن المكان", "Location question"),
  phone_number_request: l("طلب رقم الهاتف", "Phone number request"), vehicle_details: l("تفاصيل السيارة", "Vehicle details"), app_download: l("تحميل التطبيق", "App download"),
  complaint: l("شكوى", "Complaint"), purchase_intent: l("رغبة في الشراء", "Wants to buy"), spam: l("إزعاج", "Spam"), offensive_content: l("كلام مسيء", "Offensive"), unknown: l("غير واضح", "Unclear"),
};
export const platformL: Record<Platform, L> = { facebook: l("فيسبوك", "Facebook"), instagram: l("انستغرام", "Instagram") };
export const postKindL: Record<PostKind, L> = { photo: l("صورة", "Photo"), video: l("فيديو", "Video"), reel: l("ريلز", "Reel"), album: l("ألبوم صور", "Album"), link: l("رابط", "Link"), text: l("نص", "Text") };
export const modeL: Record<Mode, L> = { automatic: l("تلقائي", "Automatic"), hybrid: l("مختلط", "Hybrid"), manual: l("يدوي", "Manual") };
export const modeHelp: Record<Mode, L> = {
  automatic: l("الذكاء الاصطناعي يتولى كل شيء وينشر مباشرة، دون مراجعة. إذا لم يعرف الجواب يدعو الشخص للمراسلة على الخاص.", "AI looks after everything and publishes at once, without review. When it does not know the answer it invites the person to message you."),
  hybrid: l("تختار أنت لكل نوع من التعليقات: نشر مباشر، أو مراجعة، أو تجاهل.", "You choose for each kind of comment: publish, review or ignore."),
  manual: l("يقترح الرد فقط، ولا ينشر شيئاً قبل موافقتك.", "Only suggests replies. Nothing is published before you approve it."),
};
export const policyL: Record<Policy, L> = { auto: l("نشر مباشر", "Publish"), review: l("مراجعة", "Review"), ignore: l("تجاهل", "Ignore") };
export const roleL: Record<Role, L> = { viewer: l("مشاهد", "Viewer"), moderator: l("مشرف تعليقات", "Moderator"), tenant_admin: l("مدير", "Administrator"), tenant_owner: l("مالك", "Owner"), super_admin: l("مدير المنصة", "Platform administrator") };
export const roleHelp: Record<Exclude<Role, "super_admin">, L> = {
  viewer: l("يشاهد التعليقات والأرقام فقط.", "Sees comments and numbers only."), moderator: l("يوافق على الردود ويرفضها، ويوقف النشر عند الطوارئ.", "Approves and rejects replies, and can stop publishing."),
  tenant_admin: l("يدير الحسابات والقواعد والفريق.", "Manages accounts, rules and the team."), tenant_owner: l("كل الصلاحيات، ومنها حذف البيانات.", "Everything, including deleting data."),
};
export const processingL: Record<ProcessingStatus, L> = {
  received: l("قيد القراءة", "Being read"), awaiting_review: l("ينتظر المراجعة", "Waiting for review"), ready: l("جاهز للنشر", "Ready to publish"), publishing: l("يُنشر الآن", "Publishing"),
  published: l("نُشر الرد", "Published"), simulated: l("تجربة، لم يُنشر", "Test, not published"), skipped: l("بلا رد", "No reply"), failed: l("فشل النشر", "Failed"), removed: l("حُذف التعليق", "Comment removed"),
};
export const approvalL: Record<ApprovalStatus, L> = { none: l("بلا موافقة", "Not needed"), pending: l("تنتظر", "Pending"), auto_approved: l("تلقائية", "Automatic"), approved: l("وافق عليها شخص", "Approved by a person"), rejected: l("مرفوضة", "Rejected") };
export const accountStatusL: Record<AccountStatus, L> = { pending_selection: l("لم يُفعَّل بعد", "Not switched on yet"), active: l("متصل", "Connected"), needs_reconnect: l("يحتاج إعادة ربط", "Needs reconnecting"), disconnected: l("مفصول", "Disconnected") };
export const sourceL: Record<DecisionSource, L> = { rule: l("قاعدة كتبتها أنت", "Your rule"), keywords: l("الكلمات المعروفة", "Known words"), ai: l("الذكاء الاصطناعي", "AI"), ai_cache: l("الذكاء الاصطناعي، إجابة محفوظة", "AI, saved answer"), template_post: l("قالب المنشور", "The post's template"), template_account: l("قالب الحساب", "The account's template"), template_general: l("القالب العام", "The general template"), none: l("لا شيء بعد", "Nothing yet") };
export const subscriptionL: Record<SubscriptionStatus, L> = { trialing: l("تجربة", "Trial"), active: l("ساري", "Active"), past_due: l("متأخر الدفع", "Past due"), suspended: l("موقوف", "Suspended"), cancelled: l("ملغى", "Cancelled") };
export const templateL: Record<TemplateKey, L> = {
  price: l("السعر معروف", "Price is known"), price_unavailable: l("السعر غير محدد", "Price is not set"), available: l("السيارة متوفرة", "Car is available"), reserved: l("السيارة محجوزة", "Car is reserved"), sold: l("السيارة مباعة", "Car is sold"),
  location: l("المكان", "Location"), phone: l("رقم الهاتف", "Phone number"), details: l("التفاصيل", "Details"), app_download: l("تحميل التطبيق", "App download"),
};

const reasons: Record<string, L> = {
  manual_mode: l("الحساب على الوضع اليدوي", "The account is in manual mode"), category_review: l("اخترت مراجعة هذا النوع", "You chose to review this kind"), rule_review: l("القاعدة تطلب مراجعة", "The rule asks for a review"),
  low_confidence: l("المعنى غير مؤكد", "The meaning is not certain"), missing_facts: l("تنقص معلومة مؤكدة للرد", "A verified fact is missing"), no_reply: l("لا يوجد رد مقترح", "No reply to suggest"), needs_person: l("يحتاج رد شخص", "Needs a person"),
  ai_off: l("الذكاء الاصطناعي متوقف", "AI is off"), ai_limit: l("وصل الذكاء الاصطناعي إلى حد الإنفاق", "AI reached its spending limit"), ai_error: l("خدمة الذكاء الاصطناعي لم ترد", "The AI service did not answer"), ai_invalid: l("إجابة الذكاء الاصطناعي غير صالحة", "The AI answer was not valid"), ai_needs_human: l("الذكاء الاصطناعي يطلب شخصاً", "AI asked for a person"),
  suspicious_text: l("نص مشبوه في التعليق", "Suspicious text in the comment"), author_unknown: l("صاحب التعليق غير معروف", "The commenter is not known"), nested_comment: l("رد داخل محادثة", "Reply inside a conversation"), automation_off: l("الرد التلقائي متوقف لهذا الحساب", "Automatic replies are off for this account"),
  post_off: l("الرد التلقائي متوقف لهذا المنشور", "Automatic replies are off for this post"), post_approval: l("ردود هذا المنشور تنتظر الموافقة", "Replies on this post wait for approval"), post_limit: l("وصل المنشور إلى الحد الأقصى للردود", "The post reached its reply limit"), type_not_selected: l("هذا النوع غير مختار لهذا المنشور", "This kind is not selected for this post"),
  no_answer_needed: l("تعليق لا يحتاج رداً", "A comment that needs no answer"), handoff_reply: l("الجواب غير معروف، فدعوناه للمراسلة على الخاص", "The answer is not known, so we invited a private message"),
  emergency_stop: l("النشر موقوف", "Publishing is stopped"), repeated_author: l("رددنا على نفس الشخص 3 مرات", "Already answered this person 3 times"), account_disconnected: l("الحساب مفصول", "The account is disconnected"), subscription_inactive: l("الاشتراك غير ساري", "The subscription is not active"), plan_limit: l("انتهى حد الباقة لهذا الشهر", "The plan's monthly limit is used up"),
  category_ignored: l("اخترت تجاهل هذا النوع", "You chose to ignore this kind"), rule_ignore: l("القاعدة تتجاهله", "A rule ignores it"), small_talk: l("مجاملة لا تحتاج رداً", "A friendly remark"), no_text: l("بلا نص", "No text"),
};
const safety = l("الرد لم يجتز فحص المعلومات", "The reply did not pass the fact check");
export const reasonL = (code: string): L => reasons[code] ?? safety;

export const errorClassL: Record<string, L> = {
  auth: l("انتهت صلاحية الربط. أعد ربط الحساب ثم حاول.", "The connection expired. Reconnect the account, then retry."),
  permanent: l("ميتا رفضت الرد. ربما حُذف التعليق أو مُنع الرد عليه.", "Meta refused the reply. The comment may be gone, or replies to it are not allowed."),
  internal: l("حدث خطأ عندنا قبل النشر، ولم يُنشر شيء.", "An error on our side stopped this before publishing. Nothing was published."),
  unknown: l("لم تصلنا إجابة من ميتا، وقد يكون الرد منشوراً. افتح المنشور وتأكد قبل المحاولة.", "Meta did not answer, so the reply may already be public. Open the post and check before you retry."),
  transient: l("ميتا مشغولة. جربنا عدة مرات.", "Meta was busy. We tried several times."),
};
export const actionL: Record<string, L> = {
  "comment.approve": l("وافق على رد", "Approved a reply"), "comment.reject": l("رفض رداً", "Rejected a reply"), "comment.retry": l("أعاد المحاولة", "Retried a reply"), "post.linked": l("ربط منشوراً بإعلان", "Linked a post to a listing"), "post.settings_changed": l("غيّر إعدادات منشورات", "Changed post settings"), "post.settings_copied": l("نسخ إعدادات منشور", "Copied a post's settings"), "post.settings_reset": l("أعاد منشورات إلى إعدادات الحساب", "Returned posts to the account's settings"),
  "account.found": l("ربط حساباً", "Connected an account"), "account.activated": l("فعّل حساباً", "Switched an account on"), "account.settings_changed": l("غيّر إعدادات حساب", "Changed account settings"), "account.disconnected": l("فصل حساباً", "Disconnected an account"),
  "rule.created": l("أضاف قاعدة", "Added a rule"), "rule.changed": l("عدّل قاعدة", "Changed a rule"), "rule.deleted": l("حذف قاعدة", "Deleted a rule"), "settings.changed": l("غيّر الإعدادات", "Changed settings"),
  "tenant.stopped": l("أوقف النشر", "Stopped publishing"), "tenant.resumed": l("أعاد تشغيل النشر", "Resumed publishing"), "tenant.created": l("أنشأ المساحة", "Created the workspace"), "tenant.changed": l("غيّر الاشتراك", "Changed the subscription"), "tenant.data_deleted": l("حذف البيانات", "Deleted the data"),
  "platform.stopped": l("أوقف المنصة كلها", "Stopped the whole platform"), "platform.resumed": l("استأنف المنصة كلها", "Resumed the whole platform"), "platform.webhooks_registered": l("سجّل العنوان لدى ميتا", "Registered the address with Meta"), "platform.run": l("شغّل الفحص", "Ran the check"),
  "member.invited": l("دعا عضواً", "Invited a member"), "member.role_changed": l("غيّر صلاحية عضو", "Changed a member's role"), "member.removed": l("أزال عضواً", "Removed a member"), "member.joined": l("انضم عضو", "A member joined"),
};

export const errorL: Record<string, L> = {
  signed_out: l("انتهت الجلسة. سجل الدخول من جديد.", "Your session ended. Sign in again."), sign_in_again: l("سجل الدخول من جديد.", "Sign in again."), forbidden: l("صلاحيتك لا تسمح بهذا.", "Your role does not allow this."), not_found: l("لم نجد هذا العنصر.", "We could not find this item."),
  invalid_input: l("راجع الحقول، فيها قيمة غير مقبولة.", "Check the fields. One of the values is not accepted."), too_many_requests: l("طلبات كثيرة. انتظر دقيقة ثم حاول.", "Too many requests. Wait a minute, then try again."), not_configured: l("هذه الخدمة لم تُضبط على الخادم بعد.", "This service is not set up on the server yet."),
  already_handled: l("تعامل معه شخص آخر قبلك.", "Someone else already handled this."), check_first: l("تأكد من المنشور أولاً.", "Check the post first."), bad_reply: l("اكتب رداً لا يزيد على 500 حرف.", "Write a reply of up to 500 characters."), listing_not_found: l("لم نجد إعلاناً بهذا الرابط.", "No listing found for this link."),
  account_limit: l("وصلت إلى عدد الحسابات في باقتك. افصل حساباً أو غيّر الباقة.", "Your plan's account limit is reached. Disconnect an account or change plan."), member_limit: l("وصلت إلى عدد أعضاء باقتك.", "Your plan's member limit is reached."), subscription_inactive: l("الاشتراك غير ساري.", "The subscription is not active."), reconnect: l("أعد ربط هذا الحساب أولاً.", "Reconnect this account first."),
  already_exists: l("موجود من قبل.", "This already exists."), last_owner: l("لا بد من مالك واحد على الأقل.", "At least one owner must remain."), too_many_rules: l("وصلت إلى 300 قاعدة.", "You reached 300 rules."), confirm_mismatch: l("الاسم غير مطابق.", "The name does not match."),
  webhook_unreachable: l("الخادم لا يصل إلى عنوانه. راجع مفتاح التجاوز وكلمة التحقق في Vercel ثم أعد النشر.", "The server cannot reach its own address. Check the bypass key and the verify word in Vercel, then deploy again."), meta_refused: l("رفضت Meta الطلب. السبب في سجل الخادم.", "Meta refused the request. The reason is in the server log."),
  offline: l("تعذر الاتصال. تأكد من الانترنت ثم حاول.", "Could not connect. Check your internet, then try again."), busy: l("الخدمة مشغولة أو وصلت إلى حدها اليومي. حاول بعد قليل.", "The service is busy or has reached its daily limit. Try again shortly."), server_error: l("حدث خطأ في الخادم ولم يُحفظ شيء. حاول بعد قليل.", "The server had an error and nothing was saved. Try again shortly."), bad_origin: l("افتح الموقع من عنوانه الأصلي.", "Open the site from its own address."),
};
