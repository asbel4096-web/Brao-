import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/comment_card.dart';
import '../ui/tester.dart';
import '../ui/widgets.dart';
import 'post_tools.dart';

const _new = <String, dynamic>{'name': '', 'enabled': true, 'priority': 50, 'match': 'partial', 'keywords': <String>[], 'intent': 'unknown', 'action': 'reply', 'reply': '', 'accountIds': <String>[], 'postIds': <String>[]};

class RulesScreen extends ConsumerWidget {
  const RulesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider), admin = a.can('tenant_admin'), s = ref.watch(jsonProvider('${a.base}/settings')).value, accounts = ref.watch(jsonProvider('${a.base}/overview')).value?.list('accounts') ?? [];
    void edit(J? r) => openPage<void>(context, RulePage(r));
    return Screen(title: t('القواعد', 'Rules'), note: t('قواعدك تُقرأ أولاً، قبل الكلمات المعروفة والذكاء الاصطناعي. إذا انطبقت أكثر من قاعدة تفوز صاحبة الأولوية الأعلى.', 'Your rules are read first, before the known words and AI. When several match, the highest priority wins.'),
      actions: [if (admin) IconButton(tooltip: t('قاعدة جديدة', 'New rule'), icon: const Icon(LucideIcons.plus), onPressed: () => edit(null))],
      children: [
        Load('${a.base}/rules', (d) => d.list('rules').isEmpty
            ? Section(children: [Empty(t('لا توجد قواعد خاصة بك', 'You have no rules of your own'), t('نعرف أصلاً أسئلة السعر والتوفر والمكان والرقم باللهجة الليبية. أضف قاعدة عندما تريد رداً مختلفاً.', 'Price, availability, location and phone questions in Libyan dialect are already understood. Add a rule when you want a different answer.'), icon: LucideIcons.listChecks, action: !admin ? null : FilledButton(onPressed: () => edit(null), child: Text(t('أضف قاعدة', 'Add a rule'))))])
            : Column(children: [for (final r in d.list('rules')) _rule(context, ref, r, admin, accounts, edit)])),
        if (s != null) Tester(ai: s.b('planAi') && s.m('settings').m('ai').b('enabled') && s['provider'] != null, listings: s.m('settings').s('listingSource') == 'bratsho_car'),
      ]);
  }

  Widget _rule(BuildContext context, WidgetRef ref, J r, bool admin, List<J> accounts, void Function(J?) edit) {
    final match = switch (r.s('match')) { 'exact' => t('مطابقة تامة', 'Exact text'), 'partial' => t('يحتوي على كلمة', 'Contains'), _ => t('نوع التعليق', 'Kind of comment') }, words = r.s('match') == 'intent' ? pick(intentL[r.s('intent')]) : r.strings('keywords').join(comma);
    final on = [for (final id in r.strings('accountIds')) accounts.where((x) => x.s('id') == id).firstOrNull?.s('name') ?? id].join(comma);
    final (act, tone) = switch (r.s('action')) { 'reply' => (t('يرد', 'Replies'), Tone.blue), 'review' => (t('يرسل للمراجعة', 'Sends to review'), Tone.wait), _ => (t('يتجاهل', 'Ignores'), Tone.plain) };
    return Section(children: [
      Text(r.s('name'), style: context.text.titleSmall!.copyWith(color: r.b('enabled') ? null : context.c.muted)), const SizedBox(height: 6),
      Wrap(spacing: 6, runSpacing: 6, children: [Tag(act, tone: tone), if (!r.b('enabled')) Tag(t('متوقفة', 'Off')), Tag('${t('الأولوية', 'Priority')} ${n(r.d('priority'))}')]), const SizedBox(height: 8), Muted('$match: $words${on.isEmpty ? '' : ' ($on)'}'),
      if (r.s('action') == 'reply') ReplyBubble(r.s('reply')),
      if (admin) Wrap(children: [
        TextButton.icon(icon: const Icon(LucideIcons.pencil, size: 17), label: Text(t('تعديل', 'Edit')), onPressed: () => edit(r)),
        TextButton.icon(icon: const Icon(LucideIcons.trash2, size: 17), label: Text(t('حذف', 'Delete')), style: TextButton.styleFrom(foregroundColor: context.c.bad), onPressed: () => confirm(context, danger: true, title: t('حذف «${r.s('name')}»؟', 'Delete “${r.s('name')}”?'), yes: t('حذف القاعدة', 'Delete rule'), text: t('يتوقف عملها فوراً. الردود المنشورة لا تتغير.', 'It stops working at once. Published replies do not change.'),
          onYes: (_) async { await ref.read(apiProvider).delete('${ref.read(appProvider).base}/rules/${r.s('id')}'); reload(ref); })),
      ]),
    ]);
  }
}

class RulePage extends ConsumerStatefulWidget {
  const RulePage(this.rule, {super.key});
  final J? rule;
  @override
  ConsumerState<RulePage> createState() => _RulePageState();
}

class _RulePageState extends ConsumerState<RulePage> {
  late J _f = {for (final k in _new.keys) k: (widget.rule ?? _new)[k] ?? _new[k]};
  late String _words = _f.strings('keywords').join('\n'), _posts = _f.strings('postIds').join('\n'), _priority = '${_f['priority']}';
  List<String> _bad = [];
  void _set(String k, Object v) => setState(() => _f = {..._f, k: v});
  static List<String> _lines(String s) => {for (final x in s.split(RegExp('[\n,،]'))) if (x.trim().isNotEmpty) x.trim()}.toList();

  Future<void> _save() async {
    final id = widget.rule?.s('id'), base = '${ref.read(appProvider).base}/rules', p = int.tryParse(_priority.trim()), intent = _f.s('match') == 'intent';
    final wrong = [if (_f.s('name').trim().isEmpty) 'name', if (!intent && _lines(_words).isEmpty) 'keywords', if (_f.s('action') == 'reply' && _f.s('reply').trim().isEmpty) 'reply', if (p == null || p < 0 || p > 100) 'priority'];
    setState(() => _bad = wrong);
    if (wrong.isNotEmpty) throw ApiError('invalid_input', 400, wrong);
    final body = {..._f, 'priority': p, 'keywords': intent ? <String>[] : _lines(_words), 'postIds': _lines(_posts)}, api = ref.read(apiProvider);
    try {
      id == null ? await api.post(base, body) : await api.put('$base/$id', body);
    } on ApiError catch (e) {
      if (mounted) setState(() => _bad = e.fields);
      rethrow;
    }
  }

  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), accounts = ref.watch(jsonProvider('${a.base}/overview')).value?.list('accounts') ?? [], match = _f.s('match'), action = _f.s('action'), chosen = _f.strings('accountIds');
    String? bad(String k, String text) => _bad.any((x) => x.startsWith(k)) ? text : null;
    return Screen(title: widget.rule == null ? t('قاعدة جديدة', 'New rule') : t('تعديل القاعدة', 'Edit rule'),
      bottom: Go(t('حفظ القاعدة', 'Save rule'), _save, wide: true, done: t('حُفظت القاعدة.', 'Rule saved.'), after: () { reload(ref); Navigator.pop(context); }),
      children: [Section(children: [
        TextBox(t('اسم القاعدة', 'Rule name'), _f.s('name'), (v) => _set('name', v), max: 80, error: bad('name', t('اكتب اسماً.', 'Enter a name.'))),
        Pick(t('متى تنطبق', 'When it applies'), match, {'partial': t('التعليق يحتوي على إحدى الكلمات', 'The comment contains one of the words'), 'exact': t('التعليق هو هذا النص تماماً', 'The comment is exactly this text'), 'intent': t('التعليق من نوع معين', 'The comment is of a certain kind')}, (v) => _set('match', v)),
        if (match != 'intent') TextBox(t('الكلمات', 'Words'), _words, (v) => _words = v, lines: 3, hint: t('كلمة أو عبارة في كل سطر. لا فرق بين أ وا، ولا بين ة وه.', 'One word or phrase per line.'), error: bad('keywords', t('أضف كلمة واحدة على الأقل.', 'Add at least one word.'))),
        Pick(match == 'intent' ? t('نوع التعليق', 'Kind of comment') : t('احسبه من نوع', 'Count it as'), _f.s('intent'), {for (final i in intentL.entries) i.key: pick(i.value)}, (v) => _set('intent', v)),
        Pick(t('ماذا يحدث', 'What happens'), action, {'reply': t('الرد بهذا النص', 'Reply with this text'), 'review': t('إرسال للمراجعة', 'Send to review'), 'ignore': t('تجاهل التعليق', 'Ignore the comment')}, (v) => _set('action', v)),
        if (action != 'ignore') TemplateBox(action == 'reply' ? t('نص الرد', 'Reply text') : t('رد مقترح (اختياري)', 'Suggested reply (optional)'), _f.s('reply'), (v) => _set('reply', v), names: placeholders, error: bad('reply', t('اكتب الرد، واستخدم الرموز المذكورة فقط.', 'Write the reply and use only the listed placeholders.')), hint: t('الرموز تتبدل بالمعلومة المؤكدة. إذا كانت المعلومة ناقصة ينتظر الرد مراجعتك.', 'Placeholders are replaced with verified facts. If a fact is missing, the reply waits for you.')),
        TextBox(t('الأولوية (0 إلى 100)', 'Priority (0 to 100)'), _priority, (v) => _priority = v, ltr: true, max: 3, keyboard: TextInputType.number, error: bad('priority', t('رقم من 0 إلى 100.', 'A number from 0 to 100.'))),
        if (accounts.isNotEmpty) Labeled(t('الحسابات (اتركها فارغة لكل الحسابات)', 'Accounts (leave empty for all)'), Column(children: [for (final x in accounts) Tick('${x.s('name')} (${pick(platformL[x.s('platform')])})', chosen.contains(x.s('id')), (v) => _set('accountIds', v ? [...chosen, x.s('id')] : [for (final i in chosen) if (i != x.s('id')) i]))])),
        TextBox(t('أرقام منشورات محددة (اختياري)', 'Specific post IDs (optional)'), _posts, (v) => _posts = v, ltr: true, lines: 2, error: bad('postIds', t('رقم المنشور حروف انجليزية وأرقام فقط.', 'Post IDs contain only letters, digits, - and _.'))),
        Toggle(t('القاعدة تعمل', 'Rule is on'), _f.b('enabled'), (v) => _set('enabled', v)),
      ])]);
  }
}
