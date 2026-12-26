import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/app.dart';
import '../core/external.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/comment_card.dart';
import '../ui/widgets.dart';

class CommentScreen extends ConsumerStatefulWidget {
  const CommentScreen(this.id, this.name, {super.key});
  final String id, name;
  @override
  ConsumerState<CommentScreen> createState() => _CommentScreenState();
}

class _CommentScreenState extends ConsumerState<CommentScreen> {
  String _link = '';
  bool _checked = false;
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), path = '${a.base}/comments/${widget.id}', mod = a.can('moderator');
    Future<void> send(J body) => ref.read(apiProvider).post(path, body);
    void changed() => reload(ref);
    return Screen(title: t('تفاصيل التعليق', 'Comment details'), children: [
      Load(path, (d) {
        final c = {...d.m('comment'), 'accountName': widget.name}, post = d['post'] == null ? null : d.m('post'), link = post?.s('permalink') ?? '', listing = d['listing'] == null ? null : d.m('listing'), unknown = c.s('errorClass') == 'unknown';
        Widget open() => OutlinedButton.icon(icon: const Icon(LucideIcons.externalLink, size: 18), label: Text(t('افتح المنشور في تطبيقه', 'Open the post in its app')), onPressed: () => openPost(link));
        final facts = [
          (t('النوع', 'Kind'), pick(intentL[c.s('intent')])), (t('الثقة', 'Confidence'), '${(c.d('confidence') * 100).round()}%'), (t('مصدر الرد', 'Reply comes from'), pick(sourceL[c.s('decisionSource')])), (t('الموافقة', 'Approval'), pick(approvalL[c.s('approvalStatus')])),
          if (reasonsText(c).isNotEmpty) (t('السبب', 'Reason'), reasonsText(c)), if (c.s('repliedAt').isNotEmpty) (t('وقت الرد', 'Replied'), time(c['repliedAt'])),
        ];
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          CommentCard(c, open: false, child: c.s('processingStatus') == 'awaiting_review' ? Review(c, key: ValueKey(c.s('updatedAt'))) : null),
          if (c.s('processingStatus') == 'failed')
            Notice(pick(errorClassL[c.s('errorClass')] ?? errorClassL['internal']), tone: Tone.bad, action: !mod ? null : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (unknown && link.isNotEmpty) open(), if (unknown) Tick(t('فتحت المنشور والرد غير موجود', 'I opened the post and the reply is not there'), _checked, (v) => setState(() => _checked = v)), const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                Go(t('حاول مرة أخرى', 'Retry'), unknown && !_checked ? null : () => send({'action': 'retry', if (unknown) 'confirmed': true}), after: changed, done: t('نحاول مرة أخرى.', 'Trying again.')),
                Go(t('إغلاق بلا رد', 'Close without a reply'), () => send({'action': 'reject'}), kind: Kind.plain, after: changed, done: t('أُغلق بلا رد.', 'Closed without a reply.')),
              ]),
            ])),
          Section(title: t('كيف قرأنا التعليق', 'How it was read'), children: [for (final (k, v) in facts) Fact(k, v)]),
          if (post != null) Section(title: t('المنشور', 'The post'), children: [Auto(post.s('text').isEmpty ? t('بلا نص', 'No text') : post.s('text'), lines: 6, style: context.text.bodyMedium), if (link.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: open())]),
          if (d.b('canLinkListing'))
            Section(title: t('السيارة المعروضة في المنشور', 'The car in this post'), children: [
              listing == null ? Muted(t('لا نعرف أي سيارة يخص هذا المنشور، لذلك لا نذكر سعراً. أضف رابط الإعلان لتفعيل ردود السعر والتوفر.', 'We do not know which car this post is about, so no price is given. Add the listing link to enable price and availability replies.'))
                : Text([listing.s('title'), listing.d('price') > 0 ? '${n(listing.d('price'))} ${t('د.ل', 'LYD')}' : t('بلا سعر', 'no price'), switch (listing.s('availability')) { 'reserved' => t('محجوزة', 'Reserved'), 'sold' => t('مباعة', 'Sold'), _ => t('متوفرة', 'Available') }].join(comma), style: context.text.bodyMedium),
              if (mod) ...[const SizedBox(height: 14), TextBox(t('رابط الإعلان', 'Listing link'), _link, (v) => setState(() => _link = v), ltr: true, keyboard: TextInputType.url, placeholder: 'https://www.bratshocar.com/listings/…', max: 300, onDone: () {}),
                Go(t('ربط', 'Link'), _link.trim().isEmpty ? null : () => send({'action': 'link_listing', 'listing': _link.trim()}), kind: Kind.plain, done: t('رُبط المنشور بالإعلان.', 'The post is linked to the listing.'), after: () { setState(() => _link = ''); changed(); })],
            ]),
          if (d.list('history').isNotEmpty) Section(title: t('السجل', 'History'), children: [for (final h in d.list('history')) Fact(time(h['at']), actionL[h.s('action')] == null ? h.s('action') : pick(actionL[h.s('action')]))]),
        ]);
      }),
    ]);
  }
}
