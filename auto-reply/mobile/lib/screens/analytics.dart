import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/charts.dart';
import '../ui/widgets.dart';

class AnalyticsScreen extends ConsumerStatefulWidget {
  const AnalyticsScreen({super.key});
  @override
  ConsumerState<AnalyticsScreen> createState() => _AnalyticsScreenState();
}

class _AnalyticsScreenState extends ConsumerState<AnalyticsScreen> {
  int _days = 30;
  @override
  Widget build(BuildContext context) {
    final path = '${ref.watch(appProvider).base}/analytics?days=$_days', most = ref.watch(jsonProvider(path)).value?.d('maxDays') ?? (_days > 30 ? 90 : 30);
    return Screen(title: t('التحليلات', 'Analytics'), children: [
      Segments('$_days', {'7': t('7 أيام', '7 days'), '30': t('30 يوماً', '30 days'), if (most >= 90) '90': t('90 يوماً', '90 days')}, (v) => setState(() => _days = int.parse(v))),
      Load(path, key: ValueKey(path), (d) {
        final days = d.list('days');
        num sum(String k) => days.fold<num>(0, (a, x) => a + x.d(k));
        num group(String g, String k) => days.fold<num>(0, (a, x) => a + x.m(g).d(k));
        List<Bar> rows(List<double> Function(J) f) => [for (final x in days) (label: day(x.s('key')), values: f(x))];
        String whole(double v) => v % 1 == 0 ? n(v) : '';
        final got = sum('comments'), auto = sum('autoReplies'), ok = sum('approvedReplies'), done = sum('processed'), share = done > 0 ? (sum('aiCalls') / done * 100).round() : 0, cost = usd(sum('aiMicros'));
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(padding: const EdgeInsets.only(bottom: 16), child: Text(got == 0 ? t('لا توجد أرقام في هذه الفترة بعد.', 'No numbers for this period yet.')
              : t('وصل ${n(got)} تعليق، ونُشر ${n(auto + ok)} رد: ${n(auto)} تلقائياً و${n(ok)} بموافقة شخص.${done > 0 ? ' احتاج $share% من التعليقات إلى الذكاء الاصطناعي، بتكلفة $cost.' : ''}', '${n(got)} comments arrived and ${n(auto + ok)} replies went out: ${n(auto)} automatic and ${n(ok)} approved by a person.${done > 0 ? ' $share% of comments needed AI, at a cost of $cost.' : ''}'), style: context.text.bodyLarge)),
          Section(children: [Columns(title: t('التعليقات كل يوم', 'Comments each day'), series: [t('تعليقات', 'Comments')], format: whole, rows: rows((x) => [x.d('comments').toDouble()]))]),
          Section(children: [Columns(title: t('الردود المنشورة كل يوم', 'Replies published each day'), series: [t('تلقائية', 'Automatic'), t('بموافقة شخص', 'Approved by a person')], format: whole, rows: rows((x) => [x.d('autoReplies').toDouble(), x.d('approvedReplies').toDouble()]))]),
          Section(title: t('عمّا يسأل الناس', 'What people ask about'), children: [Bars([for (final i in intentL.entries) (label: pick(i.value), value: group('intents', i.key), platform: null)])]),
          Section(title: t('حسب المنصة', 'By platform'), children: [Bars([for (final p in platformL.entries) (label: pick(p.value), value: group('platform', p.key), platform: p.key)])]),
          Section(title: t('حسب الحساب', 'By account'), children: [Bars([for (final x in d.m('accounts').entries) (label: '${x.value}', value: group('account', x.key), platform: x.key.startsWith('instagram') ? 'instagram' : 'facebook')])]),
          Section(children: [Columns(title: t('تكلفة الذكاء الاصطناعي كل يوم', 'AI cost each day'), series: [t('التكلفة', 'Cost')], format: (v) => usd(v * 1e6), rows: rows((x) => [x.d('aiMicros') / 1e6]))]),
          if (d.d('maxDays') < 90) Muted(t('عرض 90 يوماً متاح في باقة المؤسسات.', 'The 90-day view is part of the Enterprise plan.')),
        ]);
      }),
    ]);
  }
}
