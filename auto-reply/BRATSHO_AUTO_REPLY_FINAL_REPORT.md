# Bratsho Auto Reply: final report

> **Changed after this report (2026-12-26):** the app is now fully separate from Bratsho Car. It has its own Vercel project and its own Firebase project, both named `bratsho-auto-reply`. Reading Bratsho Car's listings therefore needs a link that is not built yet. Where this report describes a shared Firebase project, [the architecture](docs/ARCHITECTURE.md) and [the deployment guide](docs/DEPLOYMENT.md) are correct.

2026-12-26. The application is built and tested against a fake Meta and a fake AI provider. It has **never** read or answered a real comment, and nothing is deployed.

## At a glance

| State | What |
| --- | --- |
| **Implemented and verified** (tests or local browser) | Webhook handling, queue, rules, keywords, templates, reply checks, approval, emergency stop, roles, tenant isolation, plans and limits, dashboard in Arabic and English, data deletion, production build |
| **Implemented, awaiting credentials** | Facebook and Instagram connection and publishing, AI provider, Google sign-in, scheduled function |
| **Awaiting Meta approval** | Serving Pages and accounts of other businesses. Nothing has been submitted yet. |
| **Blocked by external requirements** | Live check of the Meta app, business verification, publishing the app, hosting |
| **Not implemented** | Unified Login, two-step verification at sign-in, cloud key service, invitation emails, online payment (excluded by your instructions) |

## 1. Repository audit

The website is Next.js 14 on Vercel with Firebase `bratsho-car`. The Flutter app is a separate repository and was not touched. Your uncommitted work in `D:\bratsho_web` was left alone by using a separate worktree.

## 2. Meta audit

The existing app `bratsho` (4680263668888130) can be reused. It is recorded as being in development with WhatsApp only, so it cannot handle comments yet. The live dashboard was not opened because it needs your sign-in. See [the audit](docs/META_INTEGRATION_AUDIT.md).

## 3. Git branch

`feat/bratsho-auto-reply`, from `origin/main`. Committed locally, not pushed. `main` is unchanged.

## 4. Architecture

A separate Next.js app in `auto-reply/` with a Firestore queue and a one-minute scheduled sweep. See [the architecture](docs/ARCHITECTURE.md).

## 5. Implemented features

All 15 dashboard sections, plus a page for the platform administrator, sign-in, home, privacy, terms and data deletion. Manual, hybrid and automatic modes; approve, edit, reject, retry; a rule tester; one-customer and whole-platform stop.

## 6. New files

Everything in `auto-reply/`: `src` (app), `tests`, `functions`, `scripts`, `docs`, and configuration.

## 7. Modified files

One: the root `tsconfig.json`, where `auto-reply` was added to `exclude`.

## 8. Firestore changes

None made. The app will create 16 new `autoReply*` collections: your 13 and three helpers. Existing collections are never written; `listings` is only read. New indexes are listed but not deployed. See [the schema](docs/FIRESTORE_SCHEMA.md).

## 9. Firebase configuration

No production change. The current rules already block browsers from the new collections, which a test confirms. The new function uses its own codebase, `auto-reply`.

## 10. Meta permissions

Five for Facebook Pages, two more for Instagram linked to a Page, two for Instagram alone. None granted yet. See [the checklist](docs/APP_REVIEW_CHECKLIST.md).

## 11. Facebook status

Connection, Page selection, comment events and replies are implemented and tested with a fake Meta. Awaiting app configuration.

## 12. Instagram status

The same, for professional accounts, linked to a Page or alone. Personal accounts are not supported by Meta.

## 13. Webhook status

Verified locally over HTTP in the production build: signed comments were accepted and handled, and an unsigned one was refused. Not registered at Meta, because it needs a public address.

## 14. AI provider

Anthropic by default (`claude-haiku-5-5`), or any OpenAI-compatible service, chosen by variables. No real call has been made.

## 15. AI cost

Rules and templates answer first at no AI cost. An AI answer is estimated at $0.0002, and at most $0.0007. With 5,000 comments a month and 15% needing AI, that is about $0.12. See [the estimate](docs/COST_ESTIMATE.md).

## 16. Test results

147 tests pass: 90 unit, 27 integration, 21 security, 9 end to end with a fake Meta. Type check, lint and production build pass. See [the testing guide](docs/TESTING.md) for what is not covered.

## 17. Security results

Tenant isolation, roles, forged events, sessions and prompt injection are tested. No secrets were found in browser files. Shipped packages have no known vulnerabilities. There has been no outside review. See [security](docs/SECURITY.md).

## 18. Deployment status

Not deployed. The steps are in [the deployment guide](docs/DEPLOYMENT.md).

## 19. External blockers

1. Signing in to Meta and configuring the app.
2. Meta business verification, App Review and publishing the app.
3. A second Vercel project. The current Hobby plan is for non-commercial use.
4. An AI key, if you want AI.
5. Company details and legal review for the policy pages.

## 20. Exact remaining steps

1. Approve pushing this branch.
2. Create the Vercel project with Root Directory `auto-reply`, using staging Firebase values.
3. Merge and deploy the indexes, then the function, to staging.
4. Sign in to Meta and follow [the setup guide](docs/META_SETUP.md).
5. Connect one of your own Pages with publishing off, and read the suggested replies for a few days.
6. Fill the bracketed gaps in the privacy, terms and data processing texts.
7. Complete business verification and submit App Review.
8. Repeat steps 2 to 5 on production, then turn publishing on in manual mode.

---

<div dir="rtl">

## الملخص بالعربية

**التطبيق جاهز برمجياً، لكنه لا يعمل على فيسبوك وانستغرام بعد.** اختبرناه بخدمة ميتا وهمية وبيانات تجريبية. لم يقرأ أي تعليق حقيقي ولم يرد عليه، ولم يُنشر على الانترنت.

**مكتمل ومُختبر**
- استقبال التعليقات والتأكد من مصدرها، ومنع تكرار الرد.
- الرد بالقواعد والكلمات المعروفة أولاً، ثم الذكاء الاصطناعي عند الحاجة فقط.
- منع نشر أي سعر أو رقم أو رابط غير مؤكد.
- لوحة تحكم من 15 قسماً بالعربية والإنجليزية، للحاسوب والهاتف.
- الوضع اليدوي والمختلط والتلقائي، وزر إيقاف فوري.
- فصل بيانات كل عميل عن غيره.
- نجح 147 اختباراً من 147.

**مكتمل وينتظر المفاتيح:** ربط فيسبوك وانستغرام، والذكاء الاصطناعي، والدخول بحساب جوجل، والمهمة المجدولة.

**ينتظر موافقة ميتا:** خدمة صفحات العملاء الآخرين. لم يُقدَّم أي طلب بعد.

**متوقف على جهة خارجية:** إعداد تطبيق ميتا وتوثيق النشاط، والاستضافة، والمراجعة القانونية.

**غير منفذ:** الدفع الإلكتروني حسب طلبك، ورسائل الدعوة بالبريد، والتحقق بخطوتين عند الدخول، وطريقة الربط الجديدة «Unified Login»، وخدمة مفاتيح سحابية.

**لم يتغير شيء** في تطبيق فلاتر أو قاعدة البيانات أو الموقع الحالي، سوى كلمة واحدة في ملف إعداد حتى لا يفحص الموقع ملفات التطبيق الجديد.

**المطلوب منك**
1. الموافقة على رفع الفرع إلى GitHub.
2. إنشاء مشروع ثانٍ في فيرسل. الخطة المجانية لا تسمح بالاستخدام التجاري.
3. الدخول إلى ميتا وضبط التطبيق حسب الدليل.
4. إضافة اسم الشركة وعنوانها إلى صفحات الخصوصية والشروط، ومراجعتها قانونياً.
5. توثيق النشاط لدى ميتا وطلب المراجعة.

</div>

Update, 26 December 2026: the server can now enter Firebase without a stored key. The trust between Google and Vercel was created for the Preview environment, and staging reads its database. Production has no access yet. See docs/FIREBASE_ACCESS.md.
