import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/comment_card.dart';
import '../ui/widgets.dart';
import 'posts.dart';

const postIntents = ['price_inquiry', 'availability_inquiry', 'location_inquiry', 'phone_number_request', 'vehicle_details', 'app_download', 'purchase_intent', 'unknown'];
const placeholders = ['title', 'make', 'model', 'year', 'price', 'mileage', 'city', 'url', 'phone', 'location', 'app_url', 'business', 'hours', 'website', 'customer_name', 'vehicle_name', 'listing_url'];

/// The server takes 400 posts at a time.
Future<void> inParts(List<String> ids, Future<Object?> Function(List<String>) f) async {
  for (var i = 0; i < ids.length; i += 400) {
    await f(ids.sublist(i, i + 400 > ids.length ? ids.length : i + 400));
  }
}

/// A reply with buttons that write the placeholders.
class TemplateBox extends StatefulWidget {
  const TemplateBox(this.label, this.value, this.onChanged, {super.key, this.hint, this.error, this.enabled = true, this.names});
  final String label, value;
  final ValueChanged<String> onChanged;
  final String? hint, error;
  final bool enabled;
  final List<String>? names;
  @override
  State<TemplateBox> createState() => _TemplateBoxState();
}

class _TemplateBoxState extends State<TemplateBox> {
  late final _c = TextEditingController(text: widget.value);
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  void _insert(String x) {
    final s = _c.selection, v = _c.text, from = s.isValid ? s.start : v.length, to = s.isValid ? s.end : v.length, next = v.replaceRange(from, to, x);
    if (next.length > 500) return;
    _c.value = TextEditingValue(text: next, selection: TextSelection.collapsed(offset: from + x.length));
    widget.onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    final known = {'customer_name': t('اسم الزبون', "Customer's name"), 'vehicle_name': t('اسم السيارة', 'Vehicle name'), 'price': t('السعر', 'Price'), 'listing_url': t('رابط الإعلان', 'Listing link')};
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextBox(widget.label, widget.value, widget.onChanged, controller: _c, enabled: widget.enabled, lines: 4, max: 500, count: true, hint: widget.hint, error: widget.error),
      if (widget.enabled) Padding(padding: const EdgeInsets.only(bottom: 16), child: Wrap(spacing: 6, runSpacing: 2, children: [for (final x in widget.names ?? known.keys) ActionChip(label: Text(widget.names == null ? known[x]! : '\u2066{$x}\u2069'), onPressed: () => _insert('{$x}'))])),
    ]);
  }
}

class Kinds extends StatelessWidget {
  const Kinds(this.value, this.onChanged, {super.key});
  final List<String> value;
  final ValueChanged<List<String>>? onChanged;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    Text(t('أنواع التعليقات التي نرد عليها', 'Comments we answer'), style: context.text.titleSmall), Muted(t('الأنواع الأخرى تنتظر مراجعتك. الشكاوى والكلام المسيء لا يُرد عليها تلقائياً أبداً.', 'Other kinds wait for you. Complaints and insults are never answered automatically.')),
    for (final i in postIntents) Tick(i == 'unknown' ? t('أي تعليق آخر غير واضح', 'Any other, unclear comment') : pick(intentL[i]), value.contains(i), onChanged == null ? null : (v) => onChanged!(v ? [...value, i] : [for (final x in value) if (x != i) x])),
  ]);
}

class LimitBox extends StatelessWidget {
  const LimitBox(this.on, this.text, this.onChanged, {super.key, this.enabled = true, this.bad = false});
  final bool on, enabled, bad;
  final String text;
  final void Function(bool on, String text) onChanged;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    Toggle(t('حد أقصى للردود التلقائية', 'Limit automatic replies'), on, enabled ? (v) => onChanged(v, text.isEmpty ? '50' : text) : null, hint: t('بعد الوصول إليه تنتظر الردود موافقتك.', 'Once reached, replies wait for you.')),
    if (on) TextBox(t('عدد الردود', 'Number of replies'), text, (v) => onChanged(true, v), enabled: enabled, ltr: true, max: 6, keyboard: TextInputType.number, error: bad ? t('اكتب رقماً من 1 فأكثر.', 'Enter 1 or more.') : null),
  ]);
}

/// Each part is sent only when it is ticked, so posts keep whatever the person did not choose to change.
class BulkPage extends ConsumerStatefulWidget {
  const BulkPage(this.ids, {super.key});
  final List<String> ids;
  @override
  ConsumerState<BulkPage> createState() => _BulkPageState();
}

class _BulkPageState extends ConsumerState<BulkPage> {
  final _on = {'template'};
  String _template = '', _state = 'on', _limit = '';
  List<String> _intents = postIntents.sublist(0, 6);
  final _o = {'requireApproval': false, 'useKeywords': true, 'useAi': true};
  bool _limited = false;
  @override
  Widget build(BuildContext context) {
    final count = n(widget.ids.length), max = int.tryParse(_limit), badLimit = _on.contains('limit') && _limited && !((max ?? 0) >= 1), ready = _on.isNotEmpty && !(_on.contains('template') && _template.trim().isEmpty) && !badLimit;
    Widget part(String k, String label, List<Widget> children) => Section(children: [Tick(label, _on.contains(k), (v) => setState(() => v ? _on.add(k) : _on.remove(k))), if (_on.contains(k)) ...[const SizedBox(height: 10), ...children]]);
    Widget sw(String k, String l) => Toggle(l, _o[k]!, (v) => setState(() => _o[k] = v));
    final settings = {
      if (_on.contains('template')) 'template': _template, if (_on.contains('enabled')) 'enabled': _state == 'account' ? null : _state == 'on', if (_on.contains('intents')) 'intents': _intents,
      if (_on.contains('options')) ..._o, if (_on.contains('limit')) 'maxReplies': _limited ? max : null,
    };
    return Screen(title: t('إعداد $count من المنشورات', 'Set up $count posts'), note: t('يتغير ما تختاره فقط. ويمكنك تخصيص أي منشور وحده بعد ذلك.', 'Only what you tick changes. You can still adjust any post on its own later.'),
      bottom: Go(t('تطبيق على $count من المنشورات', 'Apply to $count posts'), !ready ? null : () => inParts(widget.ids, (part) => ref.read(apiProvider).patch('${ref.read(appProvider).base}/posts', {'ids': part, 'settings': settings})), wide: true, done: t('طُبّق على $count من المنشورات.', 'Applied to $count posts.'), after: () { reload(ref); Navigator.pop(context); }),
      children: [
        part('template', t('قالب رد موحد', 'One reply template'), [TemplateBox(t('قالب الرد على التعليقات', 'Reply template for comments'), _template, (v) => setState(() => _template = v), hint: t('اسم السيارة وسعرها ورابطها تؤخذ من كل منشور على حدة.', 'The vehicle, price and link come from each post separately.'))]),
        part('enabled', t('حالة الرد التلقائي', 'Automatic replies'), [Pick('', _state, {'on': t('يعمل', 'On'), 'off': t('متوقف', 'Off'), 'account': t('يتبع الحساب', 'Follows the account')}, (v) => setState(() => _state = v))]),
        part('intents', t('أنواع التعليقات', 'Kinds of comments'), [Kinds(_intents, (v) => setState(() => _intents = v))]),
        part('options', t('الموافقة والقواعد والذكاء الاصطناعي', 'Approval, rules and AI'), [sw('requireApproval', t('الردود بموافقة المسؤول', 'Replies need approval')), sw('useKeywords', t('قواعد الكلمات المفتاحية', 'Keyword rules')), sw('useAi', t('الذكاء الاصطناعي', 'AI'))]),
        part('limit', t('الحد الأقصى للردود على كل منشور', 'Reply limit for each post'), [LimitBox(_limited, _limit, (on, v) => setState(() { _limited = on; _limit = v; }), bad: badLimit)]),
      ]);
  }
}

class CopyPage extends ConsumerStatefulWidget {
  const CopyPage(this.from, {super.key});
  final String from;
  @override
  ConsumerState<CopyPage> createState() => _CopyPageState();
}

class _CopyPageState extends ConsumerState<CopyPage> {
  String _q = '';
  final Set<String> _to = {};
  @override
  Widget build(BuildContext context) {
    final base = ref.watch(appProvider).base, count = n(_to.length), word = plainText(_q);
    return Screen(title: t('نسخ إعدادات الرد', 'Copy reply settings'),
      note: t('يُنسخ القالب وكل إعدادات الرد، ومنها حالة التشغيل، وتحل محل إعدادات المنشورات المختارة. بيانات السيارة لا تُنسخ لأنها تخص هذا المنشور وحده.', 'The template and all reply settings, including whether it is on, replace those of the chosen posts. Vehicle facts are not copied: they belong to this post only.'),
      bottom: Go(_to.isEmpty ? t('اختر منشوراً', 'Choose a post') : t('نسخ إلى $count من المنشورات', 'Copy to $count posts'), _to.isEmpty ? null : () => inParts(_to.toList(), (part) => ref.read(apiProvider).post('$base/posts/copy', {'from': widget.from, 'to': part})), wide: true, done: t('نُسخت الإعدادات إلى $count من المنشورات.', 'Settings copied to $count posts.'), after: () { reload(ref); Navigator.pop(context); }),
      children: [
        TextBox('', _q, (v) => setState(() => _q = v), placeholder: t('ابحث عن منشور', 'Search for a post'), onDone: () {}),
        Load('$base/posts', (d) {
          final list = [for (final p in d.list('posts')) if (p.s('id') != widget.from && plainText('${p.s('text')} ${p.s('accountName')}').contains(word)) p];
          if (list.isEmpty) return Muted(t('لا يوجد منشور آخر مطابق.', 'No other post matches.'));
          return Column(children: [for (final p in list.take(100)) CheckboxListTile(
            value: _to.contains(p.s('id')), onChanged: (v) => setState(() => v! ? _to.add(p.s('id')) : _to.remove(p.s('id'))), contentPadding: EdgeInsets.zero, secondary: PostThumb(p, size: 48),
            title: Auto(p.s('text').trim().isEmpty ? t('بلا نص', 'No text') : p.s('text').trim(), lines: 1, style: context.text.bodyMedium), subtitle: Muted([p.s('accountName'), if (p['publishedAt'] != null) date(p['publishedAt'])].join(comma)),
          )]);
        }),
      ]);
  }
}

class TemplatesScreen extends ConsumerWidget {
  const TemplatesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Screen(title: t('القوالب الافتراضية', 'Default templates'), note: t('نستخدم قالب المنشور أولاً. إذا لم يوجد فقالب حسابه، ثم الردود الجاهزة العامة.', "A post's own template comes first, then its account's, then the general replies."),
    children: [Load('${ref.watch(appProvider).base}/posts', (d) => _Templates(d, key: ValueKey('${d.s('generalReply')}${[for (final x in d.list('accounts')) x.s('replyTemplate')]}')))]);
}

class _Templates extends ConsumerStatefulWidget {
  const _Templates(this.d, {super.key});
  final J d;
  @override
  ConsumerState<_Templates> createState() => _TemplatesState();
}

class _TemplatesState extends ConsumerState<_Templates> {
  late final _texts = {for (final x in widget.d.list('accounts')) x.s('id'): x.s('replyTemplate')};
  late String _general = widget.d.s('generalReply');
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), on = a.can('tenant_admin'), accounts = widget.d.list('accounts'), changed = [for (final x in accounts) if (_texts[x.s('id')] != x.s('replyTemplate')) x.s('id')], general = _general != widget.d.s('generalReply');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final x in accounts) Section(children: [TemplateBox(t('قالب ${x.s('name')} (${pick(platformL[x.s('platform')])})', 'Template of ${x.s('name')} (${pick(platformL[x.s('platform')])})'), _texts[x.s('id')]!, (v) => setState(() => _texts[x.s('id')] = v), enabled: on)]),
      Section(children: [TemplateBox(t('القالب العام', 'General template'), _general, (v) => setState(() => _general = v), enabled: on, hint: t('لكل الحسابات، عندما لا يوجد رد جاهز مناسب للسؤال. تُعدَّل الردود الجاهزة حسب النوع من صفحة الذكاء الاصطناعي.', 'For all accounts, when no ready-made reply fits the question. Ready-made replies by kind are edited on the AI settings page.'))]),
      if (on) Go(t('حفظ القوالب', 'Save templates'), changed.isEmpty && !general ? null : () async {
        final api = ref.read(apiProvider);
        for (final id in changed) { await api.patch('${a.base}/accounts/$id', {'replyTemplate': _texts[id]}); }
        if (general) await api.patch('${a.base}/settings', {'prompt': {'generalReply': _general}});
      }, wide: true, done: t('حُفظت القوالب.', 'Templates saved.'), after: () => reload(ref)),
    ]);
  }
}

class ReplyLogScreen extends ConsumerWidget {
  const ReplyLogScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Screen(title: t('سجل الردود', 'Reply log'), children: [
    Load('${ref.watch(appProvider).base}/posts/log', every: const Duration(seconds: 20), (d) {
      final rows = d.list('rows');
      if (rows.isEmpty) return Empty(t('لم يصل أي تعليق بعد', 'No comments yet'), t('عندما يصل تعليق سترى هنا على أي منشور كان، وما الرد، ومن وافق عليه.', 'When a comment arrives, you will see its post, the reply and how it was approved.'));
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Padding(padding: const EdgeInsets.only(bottom: 10), child: Muted(t('آخر 100 تعليق.', 'The latest 100 comments.'))), for (final r in rows) _row(context, r)]);
    }),
  ]);

  Widget _row(BuildContext context, J r) {
    final how = r.s('approvalStatus');
    return Section(children: [
      Row(children: [PlatformIcon(r.s('platform'), size: 17), const SizedBox(width: 8), Expanded(child: Text(r.s('accountName'), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.labelLarge)), Muted(time(r['receivedAt']))]),
      Padding(padding: const EdgeInsets.only(top: 6, bottom: 8), child: Text('${t('على منشور: ', 'On the post: ')}${r.s('postText').isNotEmpty ? r.s('postText') : r.b('postKnown') ? t('بلا نص', 'no text') : t('لم يُقرأ بعد', 'not read yet')}', maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.bodySmall!.copyWith(color: context.c.muted))),
      r.s('commentText').isEmpty ? Muted(t('حُذف نص التعليق', 'The comment text was removed')) : Auto(r.s('commentText'), style: context.text.bodyLarge), if (r.s('reply').isNotEmpty) ReplyBubble(r.s('reply'), sent: r.b('published')), const SizedBox(height: 12),
      Wrap(spacing: 6, runSpacing: 6, children: [
        Tag(pick(processingL[r.s('processingStatus')]), tone: statusTone(r.s('processingStatus'))),
        if (how != 'none' && how.isNotEmpty) Tag(how == 'auto_approved' ? t('تلقائي', 'Automatic') : how == 'approved' ? t('بعد موافقة المسؤول', 'After approval') : pick(approvalL[how]), tone: how == 'auto_approved' || how == 'approved' ? Tone.blue : Tone.plain),
        if (r.s('decisionSource') != 'none') Tag(pick(sourceL[r.s('decisionSource')])),
      ]),
      Align(alignment: AlignmentDirectional.centerStart, child: TextButton(onPressed: () => context.push('/comment/${r.s('id')}?name=${Uri.encodeQueryComponent(r.s('accountName'))}'), child: Text(t('التفاصيل والسجل', 'Details and history')))),
    ]);
  }
}
