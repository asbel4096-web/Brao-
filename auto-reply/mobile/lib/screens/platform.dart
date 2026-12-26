import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/widgets.dart';

class PlatformScreen extends ConsumerWidget {
  const PlatformScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider);
    if (!a.superAdmin) return Screen(title: t('العملاء والباقات', 'Customers and plans'), children: [Notice(t('هذه الصفحة لإدارة المنصة فقط.', 'This page is for platform administrators only.'), tone: Tone.bad)]);
    final api = ref.read(apiProvider), me = ref.watch(jsonProvider('/api/me')).value, platform = me?.m('platform') ?? a.platform, stopped = platform.b('stopped'), plans = ref.watch(jsonProvider('/api/admin/plans')).value?.list('plans') ?? [], names = {for (final p in plans) p.s('id'): pickJson(p['name'])};
    return Screen(title: t('العملاء والباقات', 'Customers and plans'), children: [
      if (stopped) Notice(t('النشر موقوف لكل العملاء.', 'Publishing is stopped for every customer.'), tone: Tone.bad),
      Section(title: t('حالة الخادم', 'Server setup'), children: [
        Wrap(spacing: 6, runSpacing: 6, children: [for (final (l, k) in [(t('تطبيق فيسبوك', 'Facebook app'), 'facebook'), (t('تطبيق انستغرام', 'Instagram app'), 'instagram'), (t('مزود الذكاء الاصطناعي', 'AI provider'), 'ai'), (t('النشر الفعلي', 'Real publishing'), 'publishing')]) Tag('$l: ${platform.b(k) ? t('جاهز', 'ready') : t('غير مضبوط', 'not set up')}', tone: platform.b(k) ? Tone.ok : Tone.wait)]), const SizedBox(height: 14),
        OutlinedButton(
          style: stopped ? null : OutlinedButton.styleFrom(foregroundColor: context.c.bad, side: BorderSide(color: context.c.bad)), child: Text(stopped ? t('استئناف المنصة كلها', 'Resume the whole platform') : t('إيقاف المنصة كلها', 'Stop the whole platform')),
          onPressed: () => confirm(context, danger: !stopped, title: stopped ? t('استئناف النشر لكل العملاء؟', 'Resume for every customer?') : t('إيقاف النشر لكل العملاء؟', 'Stop publishing for every customer?'), yes: stopped ? t('استئناف الكل', 'Resume all') : t('إيقاف الكل', 'Stop all'),
            text: stopped ? t('يعود كل عميل إلى إعداداته.', 'Every customer returns to their own settings.') : t('لن يُنشر أي رد على المنصة حتى تستأنف.', 'No reply is published on the platform until you resume.'), onYes: (_) async { await api.post('/api/admin/stop', {'stopped': !stopped}); reload(ref); }),
        ),
      ]),
      Section(title: t('استقبال التعليقات من Meta', 'Receiving comments from Meta'), note: t('يسجّل الخادم عنوانه لدى Meta بنفسه.', 'The server registers its own address with Meta.'), children: [
        Load('/api/admin/webhooks', rows: 1, (d) => Wrap(spacing: 6, runSpacing: 6, children: [for (final w in d.list('webhooks')) Tag('${w.s('object') == 'page' ? t('فيسبوك', 'Facebook') : t('انستغرام', 'Instagram')}: ${switch (w.s('state')) { 'ready' => t('يستقبل', 'receiving'), 'missing' => t('غير مسجل', 'not registered'), _ => t('يستعمله عنوان آخر', 'used by another address') }}', tone: switch (w.s('state')) { 'ready' => Tone.ok, 'missing' => Tone.wait, _ => Tone.bad })])), const SizedBox(height: 12),
        Go(t('تسجيل العنوان', 'Register address'), () => api.post('/api/admin/webhooks'), kind: Kind.plain, wide: true, done: t('سُجّل العنوان.', 'Address registered.'), after: () => reload(ref)),
      ]),
      Section(title: t('العملاء', 'Customers'), aside: IconButton(tooltip: t('إضافة عميل', 'Add customer'), icon: const Icon(LucideIcons.plus), onPressed: () => openPage<void>(context, _TenantPage(null, names))), children: [
        Load('/api/admin/tenants', (d) => d.list('tenants').isEmpty ? Muted(t('أضف أول عميل، ثم أخبر صاحبه أن يدخل ببريده.', 'Add the first customer, then ask the owner to sign in with their email.')) : Column(children: [
          for (final x in d.list('tenants')) Item(LucideIcons.building2, x.s('name'), () => openPage<void>(context, _TenantPage(x, names)),
            note: [names[x.s('planId')] ?? t('بلا باقة', 'No plan'), if (x.s('subscriptionStatus').isNotEmpty) pick(subscriptionL[x.s('subscriptionStatus')]), if (x.s('renewsAt').isNotEmpty) t('حتى ${date(x['renewsAt'])}', 'until ${date(x['renewsAt'])}'), t('${n(x.d('comments'))} تعليق', '${n(x.d('comments'))} comments'), usd(x.d('aiMicros')), if (x.s('status') == 'suspended') t('موقوف', 'Suspended')].join(comma)),
        ])),
      ]),
      Section(title: t('الباقات', 'Plans'), note: t('التغيير يسري على المشتركين فوراً.', 'Changes apply to subscribers at once.'), children: [
        for (final x in plans) Item(LucideIcons.creditCard, pickJson(x['name']), () => openPage<void>(context, _PlanPage(x)), note: t('${n(x.d('maxAccounts'))} حساب، ${n(x.d('maxCommentsPerMonth'))} تعليق، ${n(x.d('maxMembers'))} عضو', '${n(x.d('maxAccounts'))} accounts, ${n(x.d('maxCommentsPerMonth'))} comments, ${n(x.d('maxMembers'))} members') + (x.b('aiEnabled') ? t('، ذكاء اصطناعي حتى ${n(x.d('aiMonthlyLimitUsd'))}\$', ', AI up to \$${n(x.d('aiMonthlyLimitUsd'))}') : '')),
      ]),
    ]);
  }
}

class _TenantPage extends ConsumerStatefulWidget {
  const _TenantPage(this.x, this.plans);
  final J? x;
  final Map<String, String> plans;
  @override
  ConsumerState<_TenantPage> createState() => _TenantPageState();
}

class _TenantPageState extends ConsumerState<_TenantPage> {
  late final J _f = switch (widget.x) {
    null => {'id': '', 'name': '', 'ownerEmail': '', 'planId': widget.plans.keys.firstOrNull ?? 'starter', 'listingSource': 'none'},
    final x => {'status': x.s('status'), 'planId': x.s('planId').isEmpty ? 'starter' : x.s('planId'), 'subscriptionStatus': x.s('subscriptionStatus').isEmpty ? 'active' : x.s('subscriptionStatus'), 'renewsAt': (x.s('renewsAt').isEmpty ? DateTime.now().toUtc().toIso8601String() : x.s('renewsAt')).substring(0, 10), 'listingSource': x.s('listingSource')},
  };
  void _set(String k, Object v) => setState(() => _f[k] = v);
  @override
  Widget build(BuildContext context) {
    final x = widget.x, api = ref.read(apiProvider), ready = x != null || _f.s('name').trim().length >= 2 && RegExp(r'^[a-z0-9][a-z0-9-]{2,38}$').hasMatch(_f.s('id')) && _f.s('ownerEmail').contains('@');
    return Screen(title: x?.s('name') ?? t('إضافة عميل', 'Add customer'), children: [
      if (x == null) ...[
        TextBox(t('اسم النشاط', 'Business name'), _f.s('name'), (v) => _set('name', v), max: 80), TextBox(t('المعرّف', 'ID'), _f.s('id'), (v) => _set('id', v.trim()), ltr: true, max: 39, hint: t('حروف انجليزية صغيرة وأرقام وشرطة، مثل bratsho-car. لا يتغير لاحقاً.', 'Lowercase letters, digits and hyphens, such as bratsho-car. It cannot change later.')),
        TextBox(t('بريد المالك', "Owner's email"), _f.s('ownerEmail'), (v) => _set('ownerEmail', v.trim()), ltr: true, keyboard: TextInputType.emailAddress, hint: t('يصبح مالكاً عند أول دخول بهذا البريد.', 'They become the owner when they first sign in with it.')),
      ],
      Pick(t('الباقة', 'Plan'), _f.s('planId'), widget.plans, (v) => _set('planId', v)),
      if (x != null) ...[
        Pick(t('حالة الاشتراك', 'Subscription'), _f.s('subscriptionStatus'), {for (final s in subscriptionL.entries) s.key: pick(s.value)}, (v) => _set('subscriptionStatus', v)),
        DayPick(t('ساري حتى', 'Valid until'), _f.s('renewsAt'), (v) => _set('renewsAt', v), future: true, clear: false), Padding(padding: const EdgeInsets.only(bottom: 16), child: Muted(t('يستمر العمل 3 أيام بعد هذا التاريخ.', 'Work continues for 3 days after this date.'))),
      ],
      Pick(t('مصدر الإعلانات', 'Listing source'), _f.s('listingSource'), {'none': t('بلا', 'None'), 'bratsho_car': t('براتشو كار', 'Bratsho Car')}, (v) => _set('listingSource', v), hint: t('اختيار براتشو كار يحتاج ربطاً للقراءة فقط بين المشروعين، ولم يُنفذ بعد.', 'Bratsho Car needs a read-only link between the two projects, which is not built yet.')),
      if (x != null) Toggle(t('النشاط يعمل', 'Customer is active'), _f.s('status') == 'active', (v) => _set('status', v ? 'active' : 'suspended'), hint: t('عند الإيقاف لا تُعالج تعليقاته.', 'When off, their comments are not processed.')), const SizedBox(height: 8),
      Go(x == null ? t('إضافة العميل', 'Add customer') : t('حفظ التغييرات', 'Save changes'), !ready ? null : () => x == null ? api.post('/api/admin/tenants', _f) : api.patch('/api/admin/tenants/${x.s('id')}', _f), wide: true, done: x == null ? t('أُضيف العميل.', 'Customer added.') : t('حُفظت التغييرات.', 'Changes saved.'), after: () { reload(ref); Navigator.pop(context); ref.read(appProvider.notifier).enter(); }),
    ]);
  }
}

class _PlanPage extends ConsumerStatefulWidget {
  const _PlanPage(this.x);
  final J x;
  @override
  ConsumerState<_PlanPage> createState() => _PlanPageState();
}

class _PlanPageState extends ConsumerState<_PlanPage> {
  late final _name = {...widget.x.m('name')}, _num = {for (final k in ['maxAccounts', 'maxMembers', 'maxCommentsPerMonth', 'aiMonthlyLimitUsd']) k: '${widget.x[k]}'};
  late bool _ai = widget.x.b('aiEnabled'), _more = widget.x.b('advancedAnalytics');
  Future<void> _save() async {
    final v = {for (final e in _num.entries) e.key: num.tryParse(e.value.trim())};
    if (v.entries.any((e) => e.value == null || e.value! < (e.key == 'aiMonthlyLimitUsd' ? 0 : 1)) || _name.values.any((x) => '$x'.trim().isEmpty)) throw ApiError('invalid_input', 400);
    await ref.read(apiProvider).put('/api/admin/plans', {'id': widget.x.s('id'), 'name': {'ar': _name['ar'], 'en': _name['en']}, ...v, 'aiEnabled': _ai, 'advancedAnalytics': _more, 'order': widget.x['order']});
  }

  @override
  Widget build(BuildContext context) {
    Widget box(String k, String l) => TextBox(l, _num[k]!, (v) => _num[k] = v, ltr: true, keyboard: TextInputType.number);
    return Screen(title: t('باقة ${pickJson(widget.x['name'])}', '${pickJson(widget.x['name'])} plan'), children: [
      TextBox(t('الاسم بالعربية', 'Arabic name'), _name.s('ar'), (v) => _name['ar'] = v, max: 40), TextBox(t('الاسم بالانجليزية', 'English name'), _name.s('en'), (v) => _name['en'] = v, max: 40, ltr: true),
      box('maxAccounts', t('الحسابات', 'Accounts')), box('maxMembers', t('الأعضاء', 'Members')), box('maxCommentsPerMonth', t('تعليقات الشهر', 'Comments per month')), box('aiMonthlyLimitUsd', t('حد الذكاء الاصطناعي (\$)', 'AI limit (\$)')),
      Toggle(t('الذكاء الاصطناعي', 'AI'), _ai, (v) => setState(() => _ai = v)), Toggle(t('تحليلات 90 يوماً', '90-day analytics'), _more, (v) => setState(() => _more = v)), const SizedBox(height: 8),
      Go(t('حفظ الباقة', 'Save plan'), _save, wide: true, done: t('حُفظت الباقة.', 'Plan saved.'), after: () { reload(ref); Navigator.pop(context); }),
    ]);
  }
}
