import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../ui/widgets.dart';

class PlansScreen extends ConsumerWidget {
  const PlansScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mine = ref.watch(jsonProvider('${ref.watch(appProvider).base}/overview')).value?.m('plan').m('name').s('en'), yes = t('نعم', 'Yes'), no = t('لا', 'No');
    return Screen(title: t('الباقات', 'Plans'), note: t('لتغيير باقتك تواصل مع إدارة المنصة. لا يوجد دفع إلكتروني هنا بعد.', 'Contact the platform team to change plan. There is no online payment here yet.'), children: [
      Load('/api/admin/plans', (d) => Column(children: [
        for (final p in d.list('plans')) Section(title: pickJson(p['name']), aside: p.m('name').s('en') == mine ? Tag(t('باقتك الآن', 'Your plan'), tone: Tone.blue) : null, children: [
          Fact(t('الحسابات', 'Accounts'), n(p.d('maxAccounts'))), Fact(t('التعليقات في الشهر', 'Comments per month'), n(p.d('maxCommentsPerMonth'))), Fact(t('أعضاء الفريق', 'Team members'), n(p.d('maxMembers'))), Fact(t('القواعد والردود الجاهزة', 'Rules and ready-made replies'), yes),
          Fact(t('الذكاء الاصطناعي', 'AI'), p.b('aiEnabled') ? t('نعم، حتى ${n(p.d('aiMonthlyLimitUsd'))}\$ في الشهر', 'Yes, up to \$${n(p.d('aiMonthlyLimitUsd'))} a month') : no), Fact(t('تحليلات 90 يوماً', '90-day analytics'), p.b('advancedAnalytics') ? yes : no),
        ]),
      ])),
    ]);
  }
}
