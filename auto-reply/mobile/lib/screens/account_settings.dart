import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/widgets.dart';

class AccountSettingsScreen extends ConsumerWidget {
  const AccountSettingsScreen(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider);
    return Screen(title: t('إعدادات الحساب', 'Account settings'), children: [
      Load('${a.base}/accounts', (d) {
        final x = d.list('accounts').where((e) => e.s('id') == id).firstOrNull;
        return x == null ? Notice(errorText(null), tone: Tone.bad) : _Form(x, key: ValueKey(x.s('updatedAt')));
      }),
    ]);
  }
}

class _Form extends ConsumerStatefulWidget {
  const _Form(this.x, {super.key});
  final J x;
  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  late final J _start = {for (final k in ['automationEnabled', 'mode', 'minConfidence', 'nestedComments', 'categoryPolicy']) k: widget.x[k]};
  late J _f = {..._start};
  void _set(String k, Object v) => setState(() => _f = {..._f, k: v});

  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), off = !a.can('tenant_admin'), x = widget.x, on = _f.b('automationEnabled'), mode = _f.s('mode'), policy = _f.m('categoryPolicy'), dirty = jsonEncode(_f) != jsonEncode(_start), min = _f.d('minConfidence');
    final month = ref.watch(jsonProvider('${a.base}/overview')).value?.m('month').m('account').d(x.s('id'));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Section(title: x.s('name'), note: month == null ? null : t('${n(month)} تعليق هذا الشهر', '${n(month)} comments this month'), aside: PlatformIcon(x.s('platform'), size: 26), children: [
        Toggle(t('الرد التلقائي', 'Automatic replies'), on, off ? null : (v) => _set('automationEnabled', v), hint: t('عند إيقافه تستمر التعليقات في الوصول وينتظر كل رد موافقتك.', 'When off, comments still arrive and every reply waits for you.')),
      ]),
      Section(title: t('طريقة العمل', 'How it works'), children: [Cards(mode, [for (final m in ['automatic', 'hybrid', 'manual']) (m, pick(modeL[m]), pick(modeHelp[m]))], off || !on ? null : (v) => _set('mode', v))]),
      if (mode == 'hybrid') Section(title: t('ماذا نفعل بكل نوع من التعليقات', 'What to do with each kind of comment'), children: [
        for (final i in intentL.entries) Pick(pick(i.value), policy.s(i.key), {for (final p in policyL.entries) p.key: pick(p.value)}, off || !on ? null : (v) => _set('categoryPolicy', {...policy, i.key: v})),
      ]),
      if (mode != 'automatic') Section(children: [
        Pick(t('أقل ثقة للنشر دون مراجعة', 'Lowest confidence to publish without review'), '$min', {for (final v in ({0.6, 0.75, 0.85, 0.95, min.toDouble()}.toList()..sort())) (v == min ? '$min' : '$v'): '${(v * 100).round()}%'}, off ? null : (v) => _set('minConfidence', num.parse(v)), hint: t('كلما ارتفعت النسبة زادت المراجعة وقلت الأخطاء.', 'Higher means more reviews and fewer mistakes.')),
        Pick(t('الردود داخل محادثات الناس', 'Replies inside other conversations'), _f.s('nestedComments'), {'review': t('مراجعة', 'Review'), 'ignore': t('تجاهل', 'Ignore')}, off ? null : (v) => _set('nestedComments', v)),
      ]),
      if (!off) Go(t('حفظ الإعدادات', 'Save settings'), !dirty ? null : () => ref.read(apiProvider).patch('${a.base}/accounts/${x.s('id')}', _f), wide: true, done: t('حُفظت إعدادات الحساب.', 'Account settings saved.'), after: () => reload(ref)),
      if (!off && dirty) TextButton(onPressed: () => setState(() => _f = {..._start}), child: Text(t('تراجع', 'Undo'))),
    ]);
  }
}
