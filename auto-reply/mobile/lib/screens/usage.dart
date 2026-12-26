import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/charts.dart';
import '../ui/widgets.dart';

class UsageScreen extends ConsumerWidget {
  const UsageScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Screen(title: t('الاستهلاك والتكلفة', 'Usage and billing'), children: [
    Load('${ref.watch(appProvider).base}/usage', (d) {
      final plan = d.m('plan'), sub = d['subscription'] == null ? null : d.m('subscription'), month = d.m('month'), last = d.m('lastMonth'), ai = d.m('ai'), name = pickJson(plan['name']);
      String money(num v) => usd(v * 1e6);
      num replies(J x) => x.d('autoReplies') + x.d('approvedReplies');
      final rows = [
        (t('تعليقات', 'Comments'), n(month.d('comments')), n(last.d('comments'))), (t('ردود منشورة', 'Published replies'), n(replies(month)), n(replies(last))), (t('مرات الذكاء الاصطناعي', 'AI calls'), n(month.d('aiCalls')), n(last.d('aiCalls'))),
        (t('إجابات محفوظة بلا تكلفة', 'Saved answers, no cost'), n(month.d('aiCacheHits')), n(last.d('aiCacheHits'))), (t('كلمات مرسلة (token)', 'Tokens sent'), n(month.d('aiInputTokens')), n(last.d('aiInputTokens'))),
        (t('كلمات مستلمة (token)', 'Tokens received'), n(month.d('aiOutputTokens')), n(last.d('aiOutputTokens'))), (t('تكلفة الذكاء الاصطناعي', 'AI cost'), usd(month.d('aiMicros')), usd(last.d('aiMicros'))),
      ];
      Widget cell(String s, {bool head = false}) => Padding(padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 2), child: Text(s, style: head ? context.text.labelMedium!.copyWith(color: context.c.muted) : context.text.bodySmall));
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (!d.b('usable')) Notice(t('الاشتراك غير ساري، لذلك توقفت معالجة التعليقات. تواصل مع إدارة المنصة.', 'The subscription is not active, so comments are not processed. Contact the platform team.'), tone: Tone.bad),
        Section(title: t('باقة $name', '$name plan'), note: sub == null ? null : t('حتى ${date(sub['renewsAt'])}', 'Until ${date(sub['renewsAt'])}'), aside: sub == null ? null : Tag(pick(subscriptionL[sub.s('status')]), tone: d.b('usable') ? Tone.ok : Tone.bad), children: [
          Meter(t('تعليقات الشهر', 'Comments this month'), month.d('comments'), plan.d('maxCommentsPerMonth'), n), Meter(t('الحسابات', 'Accounts'), d.d('accounts'), plan.d('maxAccounts'), n), Meter(t('أعضاء الفريق', 'Team members'), d.d('members'), plan.d('maxMembers'), n),
          if (plan.b('aiEnabled')) ...[Meter(t('إنفاق الذكاء الاصطناعي هذا الشهر', 'AI spending this month'), month.d('aiMicros') / 1e6, min(ai.d('monthlyLimitUsd'), plan.d('aiMonthlyLimitUsd')), money), Meter(t('إنفاق الذكاء الاصطناعي اليوم', 'AI spending today'), d.m('day').d('aiMicros') / 1e6, ai.d('dailyLimitUsd'), money)],
        ]),
        Section(title: t('مقارنة بالشهر الماضي', 'Compared with last month'), note: t('تكلفة الذكاء الاصطناعي محسوبة من عدد الكلمات وسعر المزود المضبوط على الخادم.', 'AI cost is worked out from the tokens used and the provider price set on the server.'), children: [
          Table(columnWidths: const {0: FlexColumnWidth(1.7)}, border: TableBorder(horizontalInside: BorderSide(color: context.c.line)), children: [TableRow(children: [cell(''), cell(t('هذا الشهر', 'This month'), head: true), cell(t('الشهر الماضي', 'Last month'), head: true)]), for (final (a, b, c) in rows) TableRow(children: [cell(a), cell(b), cell(c)])]),
        ]),
      ]);
    }),
  ]);
}
