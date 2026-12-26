// Made from src/lib/i18n/labels.ts, so the app and the dashboard use the same words. Run tool/labels.mjs after changing that file.
import 'i18n.dart';

const Map<String, L> intentL = {
  'price_inquiry': ('سؤال عن السعر', 'Price question'),
  'availability_inquiry': ('سؤال عن التوفر', 'Availability question'),
  'location_inquiry': ('سؤال عن المكان', 'Location question'),
  'phone_number_request': ('طلب رقم الهاتف', 'Phone number request'),
  'vehicle_details': ('تفاصيل السيارة', 'Vehicle details'),
  'app_download': ('تحميل التطبيق', 'App download'),
  'complaint': ('شكوى', 'Complaint'),
  'purchase_intent': ('رغبة في الشراء', 'Wants to buy'),
  'spam': ('إزعاج', 'Spam'),
  'offensive_content': ('كلام مسيء', 'Offensive'),
  'unknown': ('غير واضح', 'Unclear'),
};

const Map<String, L> platformL = {
  'facebook': ('فيسبوك', 'Facebook'),
  'instagram': ('انستغرام', 'Instagram'),
};

const Map<String, L> postKindL = {
  'photo': ('صورة', 'Photo'),
  'video': ('فيديو', 'Video'),
  'reel': ('ريلز', 'Reel'),
  'album': ('ألبوم صور', 'Album'),
  'link': ('رابط', 'Link'),
  'text': ('نص', 'Text'),
};

const Map<String, L> modeL = {
  'automatic': ('تلقائي', 'Automatic'),
  'hybrid': ('مختلط', 'Hybrid'),
  'manual': ('يدوي', 'Manual'),
};

const Map<String, L> modeHelp = {
  'automatic': ('الذكاء الاصطناعي يتولى كل شيء وينشر مباشرة، دون مراجعة. إذا لم يعرف الجواب يدعو الشخص للمراسلة على الخاص.', 'AI looks after everything and publishes at once, without review. When it does not know the answer it invites the person to message you.'),
  'hybrid': ('تختار أنت لكل نوع من التعليقات: نشر مباشر، أو مراجعة، أو تجاهل.', 'You choose for each kind of comment: publish, review or ignore.'),
  'manual': ('يقترح الرد فقط، ولا ينشر شيئاً قبل موافقتك.', 'Only suggests replies. Nothing is published before you approve it.'),
};

const Map<String, L> policyL = {
  'auto': ('نشر مباشر', 'Publish'),
  'review': ('مراجعة', 'Review'),
  'ignore': ('تجاهل', 'Ignore'),
};

const Map<String, L> roleL = {
  'viewer': ('مشاهد', 'Viewer'),
  'moderator': ('مشرف تعليقات', 'Moderator'),
  'tenant_admin': ('مدير', 'Administrator'),
  'tenant_owner': ('مالك', 'Owner'),
  'super_admin': ('مدير المنصة', 'Platform administrator'),
};

const Map<String, L> roleHelp = {
  'viewer': ('يشاهد التعليقات والأرقام فقط.', 'Sees comments and numbers only.'),
  'moderator': ('يوافق على الردود ويرفضها، ويوقف النشر عند الطوارئ.', 'Approves and rejects replies, and can stop publishing.'),
  'tenant_admin': ('يدير الحسابات والقواعد والفريق.', 'Manages accounts, rules and the team.'),
  'tenant_owner': ('كل الصلاحيات، ومنها حذف البيانات.', 'Everything, including deleting data.'),
};

const Map<String, L> processingL = {
  'received': ('قيد القراءة', 'Being read'),
  'awaiting_review': ('ينتظر المراجعة', 'Waiting for review'),
  'ready': ('جاهز للنشر', 'Ready to publish'),
  'publishing': ('يُنشر الآن', 'Publishing'),
  'published': ('نُشر الرد', 'Published'),
  'simulated': ('تجربة، لم يُنشر', 'Test, not published'),
  'skipped': ('بلا رد', 'No reply'),
  'failed': ('فشل النشر', 'Failed'),
  'removed': ('حُذف التعليق', 'Comment removed'),
};

const Map<String, L> approvalL = {
  'none': ('بلا موافقة', 'Not needed'),
  'pending': ('تنتظر', 'Pending'),
  'auto_approved': ('تلقائية', 'Automatic'),
  'approved': ('وافق عليها شخص', 'Approved by a person'),
  'rejected': ('مرفوضة', 'Rejected'),
};

const Map<String, L> accountStatusL = {
  'pending_selection': ('لم يُفعَّل بعد', 'Not switched on yet'),
  'active': ('متصل', 'Connected'),
  'needs_reconnect': ('يحتاج إعادة ربط', 'Needs reconnecting'),
  'disconnected': ('مفصول', 'Disconnected'),
};

const Map<String, L> sourceL = {
  'rule': ('قاعدة كتبتها أنت', 'Your rule'),
  'keywords': ('الكلمات المعروفة', 'Known words'),
  'ai': ('الذكاء الاصطناعي', 'AI'),
  'ai_cache': ('الذكاء الاصطناعي، إجابة محفوظة', 'AI, saved answer'),
  'template_post': ('قالب المنشور', 'The post\'s template'),
  'template_account': ('قالب الحساب', 'The account\'s template'),
  'template_general': ('القالب العام', 'The general template'),
  'none': ('لا شيء بعد', 'Nothing yet'),
};

const Map<String, L> subscriptionL = {
  'trialing': ('تجربة', 'Trial'),
  'active': ('ساري', 'Active'),
  'past_due': ('متأخر الدفع', 'Past due'),
  'suspended': ('موقوف', 'Suspended'),
  'cancelled': ('ملغى', 'Cancelled'),
};

const Map<String, L> templateL = {
  'price': ('السعر معروف', 'Price is known'),
  'price_unavailable': ('السعر غير محدد', 'Price is not set'),
  'available': ('السيارة متوفرة', 'Car is available'),
  'reserved': ('السيارة محجوزة', 'Car is reserved'),
  'sold': ('السيارة مباعة', 'Car is sold'),
  'location': ('المكان', 'Location'),
  'phone': ('رقم الهاتف', 'Phone number'),
  'details': ('التفاصيل', 'Details'),
  'app_download': ('تحميل التطبيق', 'App download'),
};

const Map<String, L> reasons = {
  'manual_mode': ('الحساب على الوضع اليدوي', 'The account is in manual mode'),
  'category_review': ('اخترت مراجعة هذا النوع', 'You chose to review this kind'),
  'rule_review': ('القاعدة تطلب مراجعة', 'The rule asks for a review'),
  'low_confidence': ('المعنى غير مؤكد', 'The meaning is not certain'),
  'missing_facts': ('تنقص معلومة مؤكدة للرد', 'A verified fact is missing'),
  'no_reply': ('لا يوجد رد مقترح', 'No reply to suggest'),
  'needs_person': ('يحتاج رد شخص', 'Needs a person'),
  'ai_off': ('الذكاء الاصطناعي متوقف', 'AI is off'),
  'ai_limit': ('وصل الذكاء الاصطناعي إلى حد الإنفاق', 'AI reached its spending limit'),
  'ai_error': ('خدمة الذكاء الاصطناعي لم ترد', 'The AI service did not answer'),
  'ai_invalid': ('إجابة الذكاء الاصطناعي غير صالحة', 'The AI answer was not valid'),
  'ai_needs_human': ('الذكاء الاصطناعي يطلب شخصاً', 'AI asked for a person'),
  'suspicious_text': ('نص مشبوه في التعليق', 'Suspicious text in the comment'),
  'author_unknown': ('صاحب التعليق غير معروف', 'The commenter is not known'),
  'nested_comment': ('رد داخل محادثة', 'Reply inside a conversation'),
  'automation_off': ('الرد التلقائي متوقف لهذا الحساب', 'Automatic replies are off for this account'),
  'post_off': ('الرد التلقائي متوقف لهذا المنشور', 'Automatic replies are off for this post'),
  'post_approval': ('ردود هذا المنشور تنتظر الموافقة', 'Replies on this post wait for approval'),
  'post_limit': ('وصل المنشور إلى الحد الأقصى للردود', 'The post reached its reply limit'),
  'type_not_selected': ('هذا النوع غير مختار لهذا المنشور', 'This kind is not selected for this post'),
  'no_answer_needed': ('تعليق لا يحتاج رداً', 'A comment that needs no answer'),
  'handoff_reply': ('الجواب غير معروف، فدعوناه للمراسلة على الخاص', 'The answer is not known, so we invited a private message'),
  'emergency_stop': ('النشر موقوف', 'Publishing is stopped'),
  'repeated_author': ('رددنا على نفس الشخص 3 مرات', 'Already answered this person 3 times'),
  'account_disconnected': ('الحساب مفصول', 'The account is disconnected'),
  'subscription_inactive': ('الاشتراك غير ساري', 'The subscription is not active'),
  'plan_limit': ('انتهى حد الباقة لهذا الشهر', 'The plan\'s monthly limit is used up'),
  'category_ignored': ('اخترت تجاهل هذا النوع', 'You chose to ignore this kind'),
  'rule_ignore': ('القاعدة تتجاهله', 'A rule ignores it'),
  'small_talk': ('مجاملة لا تحتاج رداً', 'A friendly remark'),
  'no_text': ('بلا نص', 'No text'),
};

const Map<String, L> errorClassL = {
  'auth': ('انتهت صلاحية الربط. أعد ربط الحساب ثم حاول.', 'The connection expired. Reconnect the account, then retry.'),
  'permanent': ('ميتا رفضت الرد. ربما حُذف التعليق أو مُنع الرد عليه.', 'Meta refused the reply. The comment may be gone, or replies to it are not allowed.'),
  'internal': ('حدث خطأ عندنا قبل النشر، ولم يُنشر شيء.', 'An error on our side stopped this before publishing. Nothing was published.'),
  'unknown': ('لم تصلنا إجابة من ميتا، وقد يكون الرد منشوراً. افتح المنشور وتأكد قبل المحاولة.', 'Meta did not answer, so the reply may already be public. Open the post and check before you retry.'),
  'transient': ('ميتا مشغولة. جربنا عدة مرات.', 'Meta was busy. We tried several times.'),
};

const Map<String, L> actionL = {
  'comment.approve': ('وافق على رد', 'Approved a reply'),
  'comment.reject': ('رفض رداً', 'Rejected a reply'),
  'comment.retry': ('أعاد المحاولة', 'Retried a reply'),
  'post.linked': ('ربط منشوراً بإعلان', 'Linked a post to a listing'),
  'post.settings_changed': ('غيّر إعدادات منشورات', 'Changed post settings'),
  'post.settings_copied': ('نسخ إعدادات منشور', 'Copied a post\'s settings'),
  'post.settings_reset': ('أعاد منشورات إلى إعدادات الحساب', 'Returned posts to the account\'s settings'),
  'account.found': ('ربط حساباً', 'Connected an account'),
  'account.activated': ('فعّل حساباً', 'Switched an account on'),
  'account.settings_changed': ('غيّر إعدادات حساب', 'Changed account settings'),
  'account.disconnected': ('فصل حساباً', 'Disconnected an account'),
  'rule.created': ('أضاف قاعدة', 'Added a rule'),
  'rule.changed': ('عدّل قاعدة', 'Changed a rule'),
  'rule.deleted': ('حذف قاعدة', 'Deleted a rule'),
  'settings.changed': ('غيّر الإعدادات', 'Changed settings'),
  'tenant.stopped': ('أوقف النشر', 'Stopped publishing'),
  'tenant.resumed': ('أعاد تشغيل النشر', 'Resumed publishing'),
  'tenant.created': ('أنشأ المساحة', 'Created the workspace'),
  'tenant.changed': ('غيّر الاشتراك', 'Changed the subscription'),
  'tenant.data_deleted': ('حذف البيانات', 'Deleted the data'),
  'platform.stopped': ('أوقف المنصة كلها', 'Stopped the whole platform'),
  'platform.resumed': ('استأنف المنصة كلها', 'Resumed the whole platform'),
  'platform.webhooks_registered': ('سجّل العنوان لدى ميتا', 'Registered the address with Meta'),
  'platform.run': ('شغّل الفحص', 'Ran the check'),
  'member.invited': ('دعا عضواً', 'Invited a member'),
  'member.role_changed': ('غيّر صلاحية عضو', 'Changed a member\'s role'),
  'member.removed': ('أزال عضواً', 'Removed a member'),
  'member.joined': ('انضم عضو', 'A member joined'),
};

const Map<String, L> errorL = {
  'signed_out': ('انتهت الجلسة. سجل الدخول من جديد.', 'Your session ended. Sign in again.'),
  'sign_in_again': ('سجل الدخول من جديد.', 'Sign in again.'),
  'forbidden': ('صلاحيتك لا تسمح بهذا.', 'Your role does not allow this.'),
  'not_found': ('لم نجد هذا العنصر.', 'We could not find this item.'),
  'invalid_input': ('راجع الحقول، فيها قيمة غير مقبولة.', 'Check the fields. One of the values is not accepted.'),
  'too_many_requests': ('طلبات كثيرة. انتظر دقيقة ثم حاول.', 'Too many requests. Wait a minute, then try again.'),
  'not_configured': ('هذه الخدمة لم تُضبط على الخادم بعد.', 'This service is not set up on the server yet.'),
  'already_handled': ('تعامل معه شخص آخر قبلك.', 'Someone else already handled this.'),
  'check_first': ('تأكد من المنشور أولاً.', 'Check the post first.'),
  'bad_reply': ('اكتب رداً لا يزيد على 500 حرف.', 'Write a reply of up to 500 characters.'),
  'listing_not_found': ('لم نجد إعلاناً بهذا الرابط.', 'No listing found for this link.'),
  'account_limit': ('وصلت إلى عدد الحسابات في باقتك. افصل حساباً أو غيّر الباقة.', 'Your plan\'s account limit is reached. Disconnect an account or change plan.'),
  'member_limit': ('وصلت إلى عدد أعضاء باقتك.', 'Your plan\'s member limit is reached.'),
  'subscription_inactive': ('الاشتراك غير ساري.', 'The subscription is not active.'),
  'reconnect': ('أعد ربط هذا الحساب أولاً.', 'Reconnect this account first.'),
  'already_exists': ('موجود من قبل.', 'This already exists.'),
  'last_owner': ('لا بد من مالك واحد على الأقل.', 'At least one owner must remain.'),
  'too_many_rules': ('وصلت إلى 300 قاعدة.', 'You reached 300 rules.'),
  'confirm_mismatch': ('الاسم غير مطابق.', 'The name does not match.'),
  'webhook_unreachable': ('الخادم لا يصل إلى عنوانه. راجع مفتاح التجاوز وكلمة التحقق في Vercel ثم أعد النشر.', 'The server cannot reach its own address. Check the bypass key and the verify word in Vercel, then deploy again.'),
  'meta_refused': ('رفضت Meta الطلب. السبب في سجل الخادم.', 'Meta refused the request. The reason is in the server log.'),
  'offline': ('تعذر الاتصال. تأكد من الانترنت ثم حاول.', 'Could not connect. Check your internet, then try again.'),
  'busy': ('الخدمة مشغولة أو وصلت إلى حدها اليومي. حاول بعد قليل.', 'The service is busy or has reached its daily limit. Try again shortly.'),
  'server_error': ('حدث خطأ في الخادم ولم يُحفظ شيء. حاول بعد قليل.', 'The server had an error and nothing was saved. Try again shortly.'),
  'bad_origin': ('افتح الموقع من عنوانه الأصلي.', 'Open the site from its own address.'),
};

L reasonL(String code) => reasons[code] ?? ('الرد لم يجتز فحص المعلومات', 'The reply did not pass the fact check');
