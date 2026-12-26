import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import 'comment_card.dart';
import 'widgets.dart';

/// Tries a comment against the live settings. Nothing is stored or published.
class Tester extends ConsumerStatefulWidget {
  const Tester({super.key, this.post, this.disabled = false, this.ai = false, this.listings = false});
  final String? post;
  final bool disabled, ai, listings;
  @override
  ConsumerState<Tester> createState() => _TesterState();
}

class _TesterState extends ConsumerState<Tester> {
  String _text = '', _account = '', _listing = '', _asked = '';
  bool _ai = false;
  J? _d;
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), post = widget.post;
    if (!a.can('moderator')) return const SizedBox();
    final accounts = ref.watch(jsonProvider('${a.base}/overview')).value?.list('accounts') ?? [];
    return Section(
      title: post == null ? t('جرّب تعليقاً', 'Try a comment') : t('جرّب تعليقاً على هذا المنشور', 'Try a comment on this post'),
      note: post == null ? t('اكتب تعليقاً كما يكتبه الزبون لترى ماذا سنفعل. لا يُحفظ شيء ولا يُنشر.', 'Write a comment the way a customer would, and see what happens. Nothing is saved or published.')
          : widget.disabled ? t('احفظ التغييرات أولاً لتجربها.', 'Save your changes first to try them.') : t('يستخدم الإعدادات المحفوظة. لا يُنشر شيء.', 'Uses the saved settings. Nothing is published.'),
      children: [
        TextBox(t('التعليق', 'Comment'), _text, (v) => setState(() => _text = v), max: 1000, placeholder: t('شن سعرها؟', 'How much is it?'), onDone: () {}),
        if (post == null) Pick(t('كأنه على حساب', 'As if on account'), _account, {'': t('إعدادات عامة، وضع مختلط', 'General settings, hybrid mode'), for (final x in accounts) x.s('id'): '${x.s('name')} (${pick(platformL[x.s('platform')])})'}, (v) => setState(() => _account = v)),
        if (post == null && widget.listings) TextBox(t('رابط إعلان السيارة (اختياري)', 'Car listing link (optional)'), _listing, (v) => _listing = v, ltr: true, keyboard: TextInputType.url),
        if (post == null && widget.ai) Tick(t('اسأل الذكاء الاصطناعي إذا لزم (تُحسب التكلفة)', 'Ask AI if needed (this costs money)'), _ai, (v) => setState(() => _ai = v)),
        Go(t('جرّب', 'Try it'), kind: Kind.plain, wide: true, widget.disabled || _text.trim().isEmpty ? null : () async {
          final asked = _text, r = await ref.read(apiProvider).post('${a.base}/preview', {'text': asked, if (post != null) 'post': post else ...{'useAi': _ai, if (_account.isNotEmpty) 'accountId': _account, if (_listing.trim().isNotEmpty) 'listing': _listing.trim()}});
          if (mounted) setState(() { _asked = asked; _d = r.m('decision'); });
        }),
        if (_d case final d?) _outcome(context, d),
      ],
    );
  }

  Widget _outcome(BuildContext context, J d) {
    final action = d.s('action'), why = reasonsText(d);
    return Semantics(
      liveRegion: true,
      child: Container(
        margin: const EdgeInsets.only(top: 14), padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: context.c.fill, borderRadius: BorderRadius.circular(14)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Auto(_asked, style: context.text.bodyLarge), d.s('reply').isEmpty ? Padding(padding: const EdgeInsets.only(top: 8), child: Muted(t('بلا رد', 'No reply'))) : ReplyBubble(d.s('reply'), sent: true), if (d.s('privateReply').isNotEmpty) PrivateNote(d.s('privateReply'), ''), const SizedBox(height: 12),
          Wrap(spacing: 6, runSpacing: 6, children: [
            Tag(switch (action) { 'publish' => t('يُنشر مباشرة', 'Would be published'), 'review' => t('ينتظر المراجعة', 'Would wait for review'), _ => t('لا نرد عليه', 'Would be left alone') }, tone: switch (action) { 'publish' => Tone.ok, 'review' => Tone.wait, _ => Tone.plain }),
            Tag(pick(intentL[d.s('intent')])), Tag(pick(sourceL[d.s('source')])),
          ]),
          if (why.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Muted('${t('السبب: ', 'Reason: ')}$why')),
        ]),
      ),
    );
  }
}
