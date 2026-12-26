import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/external.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../ui/tester.dart';
import '../ui/widgets.dart';
import 'post_tools.dart';
import 'posts.dart';

class PostScreen extends ConsumerWidget {
  const PostScreen(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Screen(title: t('المنشور وردوده', 'Post and replies'), children: [
    Load('${ref.watch(appProvider).base}/posts/$id', (d) => _Form(d, key: ValueKey(jsonEncode([d['settings'], d['replyCount']])))),
  ]);
}

class _Form extends ConsumerStatefulWidget {
  const _Form(this.d, {super.key});
  final J d;
  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  late final J _start = widget.d.m('settings');
  late J _s = {..._start};
  late bool _limited = _start['maxReplies'] != null;
  late String _limit = _start['maxReplies'] == null ? '' : '${_start['maxReplies']}', _price = _start['price'] == null ? '' : '${_start['price']}';
  List<String> _bad = [];
  void _up(String k, Object? v) => setState(() => _s = {..._s, k: v});

  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), on = a.can('tenant_admin'), d = widget.d, post = d.m('post'), account = d.m('account'), inherited = d.m('inherited'), listing = d['listing'] == null ? null : d.m('listing'), path = '${a.base}/posts', id = post.s('id');
    final price = _price.trim().isEmpty ? null : num.tryParse(_price.trim()) ?? 0, max = _limited ? int.tryParse(_limit.trim()) ?? 0 : null, now = {..._s, 'maxReplies': max, 'price': price}, dirty = jsonEncode(now) != jsonEncode(_start);
    bool bad(String k) => _bad.any((x) => x == k || x.startsWith('settings.$k'));
    final state = switch (_s['enabled']) { null => 'account', true => 'on', _ => 'off' }, used = d.d('replyCount');
    void saved() => reload(ref);

    Future<void> save() async {
      final link = _s.s('listingUrl');
      final wrong = [
        if (max != null && max < 1) 'maxReplies', if (price != null && price <= 0) 'price', if (link.isNotEmpty && !RegExp(r'^https://[^\s/]+\.\S+$').hasMatch(link)) 'listingUrl',
        if (RegExp(r'\{([^}]*)\}').allMatches(_s.s('template')).any((m) => !placeholders.contains(m[1]))) 'template',
      ];
      setState(() => _bad = wrong);
      if (wrong.isNotEmpty) throw ApiError('invalid_input', 400, wrong);
      try {
        await ref.read(apiProvider).patch(path, {'ids': [id], 'settings': now});
      } on ApiError catch (e) {
        if (mounted) setState(() => _bad = e.fields);
        rethrow;
      }
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Section(children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          PostThumb(post, size: 96), const SizedBox(width: 14),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [PlatformIcon(post.s('platform'), size: 17), const SizedBox(width: 6), Expanded(child: Text(post.s('accountName'), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.titleSmall))]),
            if (post['publishedAt'] != null) Muted(date(post['publishedAt'])), if (post['commentsCount'] != null) Muted(t('${n(post.d('commentsCount'))} تعليق', '${n(post.d('commentsCount'))} comments')), Muted(t('نُشر ${n(d.d('published'))} رد من هنا', '${n(d.d('published'))} replies published from here')),
          ])),
        ]),
        const SizedBox(height: 12), Auto(post.s('text').isEmpty ? t('بلا نص', 'No text') : post.s('text'), lines: 8, style: context.text.bodyMedium),
        if (post.s('permalink').isNotEmpty) Align(alignment: AlignmentDirectional.centerStart, child: TextButton.icon(icon: const Icon(LucideIcons.externalLink, size: 18), label: Text(t('افتح المنشور في تطبيقه', 'Open the post in its app')), onPressed: () => openPost(post.s('permalink')))),
      ]),
      Section(children: [
        TemplateBox(t('قالب الرد على التعليقات', 'Reply template for comments'), _s.s('template'), (v) => _up('template', v), enabled: on, error: bad('template') ? t('استخدم الرموز المذكورة فقط.', 'Use only the listed placeholders.') : null,
          hint: _s.s('template').trim().isNotEmpty ? t('هذا القالب خاص بهذا المنشور. إذا لم يعطنا الموقع اسم الزبون نحذف الرمز من الرد، وإذا نقصت معلومة أخرى ينتظر الرد مراجعتك.', "This template belongs to this post only. If the customer's name is not available, it is left out; if another fact is missing, the reply waits for you.")
              : inherited.s('level') == 'account' ? t('فارغ، فيُستخدم قالب الحساب: ${inherited.s('text')}', "Empty, so the account's template is used: ${inherited.s('text')}") : t('فارغ، ولا يوجد قالب للحساب، فتُستخدم الردود الجاهزة العامة حسب نوع السؤال.', 'Empty, and the account has no template, so the general ready-made replies are used.')),
      ]),
      Section(title: t('الرد التلقائي على هذا المنشور', 'Automatic replies on this post'), children: [
        Cards(state, [
          ('on', t('يعمل', 'On'), t('يرد على الأنواع المختارة أدناه.', 'Answers the kinds chosen below.')), ('off', t('متوقف', 'Off'), t('كل رد ينتظر موافقتك.', 'Every reply waits for you.')),
          ('account', t('يتبع الحساب', 'Follows the account'), account.s('mode') == 'manual' ? t('الحساب الآن على الوضع اليدوي.', 'The account is in manual mode now.') : t('حسب إعدادات الحساب.', 'As the account is set.')),
        ], on ? (v) => _up('enabled', v == 'account' ? null : v == 'on') : null),
        if (_s['enabled'] == true && !account.b('automationEnabled')) Notice(t('الرد التلقائي متوقف للحساب كله، فلن يُنشر شيء هنا حتى تشغله من إعدادات الحساب.', 'Automatic replies are off for the whole account, so nothing is published here until you switch it on in the account settings.'), tone: Tone.wait),
        if (_s['enabled'] == true) Padding(padding: const EdgeInsets.only(top: 8), child: Kinds(_s.strings('intents'), on ? (v) => _up('intents', v) : null)),
      ]),
      Section(children: [
        Toggle(t('الردود بموافقة المسؤول', 'Replies need approval'), _s.b('requireApproval'), on ? (v) => _up('requireApproval', v) : null, hint: t('نجهز الرد ولا ننشره قبل أن توافق عليه.', 'The reply is prepared but not published before you approve it.')),
        Toggle(t('قواعد الكلمات المفتاحية', 'Keyword rules'), _s.b('useKeywords'), on ? (v) => _up('useKeywords', v) : null, hint: t('إذا انطبقت قاعدة من صفحة «القواعد» يُستخدم ردها بدل القالب.', 'When a rule from the Rules page matches, its reply is used instead of the template.')),
        Toggle(t('الذكاء الاصطناعي', 'AI'), _s.b('useAi'), on ? (v) => _up('useAi', v) : null, hint: t('يُستخدم للتعليقات التي لا نعرف نوعها، إذا كان مشغلاً لنشاطك.', 'Used for comments whose kind is not recognised, when AI is on for your business.')),
        LimitBox(_limited, _limit, (x, v) => setState(() { _limited = x; _limit = v; }), enabled: on, bad: bad('maxReplies')),
        if (_start['maxReplies'] != null && used > 0) ...[Muted(t('استُخدم ${n(used)} من الحد', '${n(used)} used')), if (on) Go(t('ابدأ العد من جديد', 'Start counting again'), () => ref.read(apiProvider).patch(path, {'ids': [id], 'settings': {'maxReplies': _start['maxReplies']}, 'resetCount': true}), kind: Kind.quiet, done: t('بدأ العد من جديد.', 'Counting starts again.'), after: saved)],
      ]),
      Section(title: t('بيانات السيارة في هذا المنشور', 'The vehicle in this post'), note: listing != null ? t('مرتبط بإعلان «${listing.s('title')}»، وبياناته هي المستخدمة.', 'Linked to the listing “${listing.s('title')}”, whose facts are used.') : t('اكتبها إذا استخدمت رموز السيارة أو السعر أو الرابط في القالب.', 'Fill these in if the template uses the vehicle, price or link.'), children: [
        if (listing == null) ...[
          TextBox(t('اسم السيارة', 'Vehicle name'), _s.s('vehicleName'), (v) => _up('vehicleName', v), enabled: on, max: 160),
          TextBox(t('السعر', 'Price'), _price, (v) => setState(() => _price = v), enabled: on, ltr: true, keyboard: const TextInputType.numberWithOptions(decimal: true), error: bad('price') ? t('اكتب رقماً أكبر من صفر.', 'Enter a number above zero.') : null),
          TextBox(t('رابط الإعلان', 'Listing link'), _s.s('listingUrl'), (v) => _up('listingUrl', v.trim()), enabled: on, ltr: true, max: 300, keyboard: TextInputType.url, placeholder: 'https://', error: bad('listingUrl') ? t('رابط كامل يبدأ بـ https://', 'A full link starting with https://') : null),
        ],
      ]),
      if (on) ...[
        Go(t('حفظ إعدادات المنشور', 'Save post settings'), dirty ? save : null, wide: true, done: t('حُفظت إعدادات هذا المنشور.', "This post's settings are saved."), after: saved), const SizedBox(height: 8),
        OutlinedButton.icon(icon: const Icon(LucideIcons.copy, size: 18), label: Text(dirty ? t('احفظ أولاً لتنسخ إلى منشورات أخرى', 'Save first to copy to other posts') : t('نسخ إلى منشورات أخرى', 'Copy to other posts')), onPressed: dirty ? null : () => openPage<void>(context, CopyPage(id))), const SizedBox(height: 14),
      ],
      Tester(post: id, disabled: dirty),
    ]);
  }
}
