import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/tester.dart';
import '../ui/widgets.dart';

class AiScreen extends ConsumerWidget {
  const AiScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Screen(title: t('الذكاء الاصطناعي', 'AI settings'), note: t('يُستخدم فقط عندما لا تكفي قواعدك والكلمات المعروفة، حتى تبقى التكلفة منخفضة.', 'Used only when your rules and the known words are not enough, which keeps the cost low.'),
    children: [Load('${ref.watch(appProvider).base}/settings', (d) => _Forms(d, key: ValueKey('${d.m('prompt')['version']}${jsonEncode([for (final k in ['ai', 'replyAll', 'privatePrice']) d.m('settings')[k]])}')))]);
}

class _Forms extends ConsumerStatefulWidget {
  const _Forms(this.d, {super.key});
  final J d;
  @override
  ConsumerState<_Forms> createState() => _FormsState();
}

class _FormsState extends ConsumerState<_Forms> {
  late final J _ai = widget.d.m('settings').m('ai'), _prompt = widget.d.m('prompt');
  late bool _on = _ai.b('enabled'), _all = widget.d.m('settings').b('replyAll'), _private = widget.d.m('settings').b('privatePrice');
  late String _day = '${_ai['dailyLimitUsd'] ?? 0}', _month = '${_ai['monthlyLimitUsd'] ?? 0}', _tone = _prompt.s('tone'), _ins = _prompt.s('instructions');
  late final Map<String, J> _tpl = {for (final k in templateL.keys) k: {..._prompt.m('templates').m(k)}};
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), d = widget.d, may = a.can('tenant_admin'), plan = d.b('planAi'), provider = d['provider'] == null ? null : d.m('provider'), ready = plan && provider != null, limit = n(d.d('planAiLimitUsd'));
    final silent = [for (final x in ref.watch(jsonProvider('${a.base}/accounts')).value?.list('accounts') ?? <J>[]) if (x.s('status') == 'active' && !x.b('canMessage')) x.s('name')];
    Future<void> put(J body) => ref.read(apiProvider).patch('${a.base}/settings', body);
    void saved() => reload(ref);
    num money(String s, num max) { final v = num.tryParse(s.trim()); return v == null || v < 0 || v > max ? throw ApiError('invalid_input', 400) : v; }
    const decimal = TextInputType.numberWithOptions(decimal: true);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (!plan) Notice(t('باقتك الحالية تعمل بالقواعد فقط، دون ذكاء اصطناعي.', 'Your current plan works with rules only, without AI.'), tone: Tone.wait)
      else if (provider == null) Notice(t('لا يوجد مزود ذكاء اصطناعي مضبوط على الخادم. تعمل القواعد والكلمات المعروفة كالمعتاد، وما لا تعرفه ينتظر المراجعة.', 'No AI provider is set up on the server. Rules and known words work as usual, and everything else waits for review.'), tone: Tone.wait),
      Section(title: t('التشغيل وحدود الإنفاق', 'Use and spending limits'), note: provider == null ? null : t('النموذج المستخدم: ${provider.s('model')}', 'Model in use: ${provider.s('model')}'), children: [
        Toggle(t('استخدام الذكاء الاصطناعي', 'Use AI'), _on && ready, may && ready ? (v) => setState(() => _on = v) : null, hint: t('لا يستطيع ذكر سعر أو رقم أو رابط غير مؤكد: كل رد يُفحص قبل النشر.', 'It cannot state an unverified price, number or link: every reply is checked before publishing.')), const SizedBox(height: 10),
        TextBox(t('حد اليوم بالدولار', 'Daily limit in US dollars'), _day, (v) => _day = v, enabled: may && ready, ltr: true, keyboard: decimal, hint: t('عند الوصول إليه تنتظر التعليقات المراجعة.', 'When reached, comments wait for review.')),
        TextBox(t('حد الشهر بالدولار', 'Monthly limit in US dollars'), _month, (v) => _month = v, enabled: may && ready, ltr: true, keyboard: decimal, hint: plan ? t('حد باقتك $limit\$، ونأخذ الأقل منهما.', "Your plan's limit is \$$limit. The lower of the two applies.") : null),
        if (may && ready) Go(t('حفظ الحدود', 'Save limits'), () async => put({'ai': {..._ai, 'enabled': _on, 'dailyLimitUsd': money(_day, 1000), 'monthlyLimitUsd': money(_month, 10000)}}), wide: true, done: t('حُفظت الحدود.', 'Limits saved.'), after: saved),
      ]),
      Section(title: t('ماذا يرد عليه', 'What it answers'), children: [
        Toggle(t('الرد على كل التعليقات', 'Reply to every comment'), _all && ready, may && ready ? (v) => setState(() => _all = v) : null, hint: t('يشمل المدح والدعاء والتحية والآراء. تبقى الإهانات والإعلانات المزعجة وحديث الناس مع بعضهم بلا رد. يعمل مع الحسابات التلقائية والمنشورات المفعلة.', 'Includes praise, prayers, greetings and opinions. Insults, spam and people talking to each other stay unanswered. Works for automatic accounts and posts that are switched on.')), const SizedBox(height: 10),
        Toggle(t('إرسال السعر على الخاص', 'Send the price privately'), _private, may ? (v) => setState(() => _private = v) : null, hint: t('من يسأل عن السعر يصله السعر برسالة خاصة، ثم يُنشر تحت تعليقه «تم إرسال السعر على الخاص». إذا لم تصل الرسالة أو لم يُعرف السعر ندعوه للمراسلة بدلاً من ذلك.', 'Whoever asks for the price gets it in a private message, and the public reply says so. When the message cannot be delivered or the price is not known, we invite them to write instead.')), const SizedBox(height: 10),
        if (_private && silent.isNotEmpty) Notice(t('ميتا لم تسمح بعد بالرسائل الخاصة لهذه الحسابات: ${silent.join('، ')}. أعد ربطها ووافق على صلاحية الرسائل.', 'Meta does not allow private messages yet for: ${silent.join(', ')}. Reconnect them and accept the messaging permission.'), tone: Tone.wait),
        if (may) Go(t('حفظ الاختيار', 'Save choice'), () => put({'replyAll': _all, 'privatePrice': _private}), wide: true, done: t('حُفظ الاختيار.', 'Choice saved.'), after: saved),
      ]),
      Section(title: t('أسلوب الرد', 'Voice'), children: [
        TextBox(t('الأسلوب', 'Tone'), _tone, (v) => _tone = v, enabled: may, max: 200), TextBox(t('تعليمات إضافية', 'Extra instructions'), _ins, (v) => _ins = v, enabled: may, max: 2000, lines: 5, hint: t('مثال: لا تتحدث عن التقسيط، واطلب من الزبون الاتصال.', 'Example: do not discuss instalments; ask the customer to call.')),
        if (may) Go(t('حفظ الأسلوب', 'Save voice'), () => put({'prompt': {'tone': _tone, 'instructions': _ins}}), wide: true, done: t('حُفظ الأسلوب.', 'Voice saved.'), after: saved),
      ]),
      Section(title: t('الردود الجاهزة', 'Ready-made replies'), note: t('تُستخدم للأسئلة المعروفة دون ذكاء اصطناعي ودون تكلفة. الرموز بين القوسين تتبدل بمعلومة مؤكدة.', 'Used for known questions, with no AI and no cost. The names in braces are replaced with verified facts.'), children: [
        for (final k in templateL.entries) for (final l in ['ar', 'en']) TextBox('${pick(k.value)} (${l == 'ar' ? t('عربي', 'Arabic') : t('انجليزي', 'English')})', _tpl[k.key]!.s(l), (v) => _tpl[k.key]![l] = v, enabled: may, lines: 2, max: 500),
        if (may) Go(t('حفظ الردود الجاهزة', 'Save ready-made replies'), () => put({'prompt': {'templates': _tpl}}), wide: true, done: t('حُفظت الردود الجاهزة.', 'Ready-made replies saved.'), after: saved),
      ]),
      Tester(ai: ready && _ai.b('enabled'), listings: d.m('settings').s('listingSource') == 'bratsho_car'),
    ]);
  }
}
