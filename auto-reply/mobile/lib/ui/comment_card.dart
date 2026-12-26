import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import 'widgets.dart';

Tone statusTone(String s) => switch (s) { 'published' => Tone.ok, 'awaiting_review' => Tone.wait, 'ready' || 'publishing' || 'received' => Tone.blue, 'failed' => Tone.bad, _ => Tone.plain };

/// The customer's name is added only while sending.
String shown(String s) => s.replaceAll('{customer_name}', t('[اسم الزبون]', "[customer's name]"));
String reasonsText(J c) => c.strings('reasons').map((x) => pick(reasonL(x))).join(comma);

/// The answer, hanging from the comment as it does on the post.
class ReplyBubble extends StatelessWidget {
  const ReplyBubble(this.text, {super.key, this.sent = false});
  final String text;
  final bool sent;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsetsDirectional.only(top: 10, start: 22),
    child: Align(
      alignment: AlignmentDirectional.centerStart,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10), decoration: BoxDecoration(color: sent ? context.c.brand : context.c.soft, borderRadius: BorderRadiusDirectional.only(topStart: const Radius.circular(4), topEnd: const Radius.circular(16), bottomStart: const Radius.circular(16), bottomEnd: const Radius.circular(16)), border: sent ? null : Border.all(color: context.c.line)),
        child: Auto(shown(text), style: context.text.bodyMedium!.copyWith(color: sent ? context.c.onBrand : null)),
      ),
    ),
  );
}

class CommentCard extends ConsumerWidget {
  const CommentCard(this.c, {super.key, this.child, this.open = true});
  final J c;
  final Widget? child;
  final bool open;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final status = c.s('processingStatus'), rejected = c.s('approvalStatus') == 'rejected', reply = c.s('publishedReply').isNotEmpty ? c.s('publishedReply') : c.s('suggestedReply');
    void go() => context.push('/comment/${c.s('id')}?name=${Uri.encodeQueryComponent(c.s('accountName'))}');
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: context.c.surface, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: context.c.line)), clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: open && child == null ? go : null,
          child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [PlatformIcon(c.s('platform'), size: 18), const SizedBox(width: 8), Expanded(child: Text(c.s('accountName'), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.labelLarge)), Muted(time(c['receivedAt']))]),
            const SizedBox(height: 10),
            c.s('commentText').isEmpty ? Muted(t('حُذف نص التعليق', 'The comment text was removed')) : Auto(c.s('commentText'), style: context.text.bodyLarge),
            child ?? (reply.isEmpty ? const SizedBox() : ReplyBubble(reply, sent: c.s('publishedReply').isNotEmpty)),
            if (c.s('privateReply').isNotEmpty) PrivateNote(c.s('privateReply'), c.s('privateStatus')),
            const SizedBox(height: 12),
            Wrap(spacing: 6, runSpacing: 6, children: [Tag(pick(rejected ? approvalL['rejected'] : processingL[status]), tone: rejected ? Tone.plain : statusTone(status)), if (status != 'received') Tag(pick(intentL[c.s('intent')]))]),
            if (open && child != null) Align(alignment: AlignmentDirectional.centerStart, child: TextButton(onPressed: go, child: Text(t('التفاصيل والسجل', 'Details and history')))),
          ])),
        ),
      ),
    );
  }
}

/// Read the suggestion, change it if needed, then publish or reject.
class Review extends ConsumerStatefulWidget {
  const Review(this.c, {super.key});
  final J c;
  @override
  ConsumerState<Review> createState() => _ReviewState();
}

class _ReviewState extends ConsumerState<Review> {
  late String _text = widget.c.s('suggestedReply');
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), c = widget.c, before = c.s('suggestedReply'), edited = _text.trim() != before.trim(), why = reasonsText(c), path = '${a.base}/comments/${c.s('id')}', live = a.platform.b('publishing');
    void changed() => reload(ref);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const SizedBox(height: 10),
      if (why.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(t('ينتظر لأن: $why', 'Waiting because: $why'), style: context.text.bodySmall!.copyWith(color: context.c.wait))),
      if (!a.can('moderator')) ...[if (before.isNotEmpty) ReplyBubble(before)] else ...[
        TextBox('', _text, (v) => setState(() => _text = v), lines: 3, max: 500, count: true, placeholder: t('اكتب الرد هنا', 'Write the reply here')),
        Row(children: [
          Expanded(flex: 3, child: Go(edited && before.isNotEmpty ? t('نشر الرد المعدل', 'Publish edited reply') : t('نشر الرد', 'Publish reply'), _text.trim().isEmpty ? null : () => ref.read(apiProvider).post(path, {'action': 'approve', if (edited) 'reply': _text}), wide: true, after: changed,
            done: live ? t('وافقت، والرد في طريقه للنشر.', 'Approved. The reply is on its way.') : t('وافقت. وضع التجربة يعمل، فلم يُنشر الرد.', 'Approved. Test mode is on, so it was not published.'))),
          const SizedBox(width: 10),
          Expanded(flex: 2, child: Go(t('رفض', 'Reject'), () => ref.read(apiProvider).post(path, {'action': 'reject'}), kind: Kind.plain, wide: true, after: changed, done: t('رُفض الرد ولن يُنشر.', 'Rejected. Nothing will be published.'))),
        ]),
      ],
    ]);
  }
}

/// What goes to the person's inbox, and whether it arrived.
class PrivateNote extends StatelessWidget {
  const PrivateNote(this.text, this.status, {super.key});
  final String text, status;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 10),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Muted(switch (status) {
        'sent' => t('وصلته رسالة خاصة:', 'Sent as a private message:'),
        'failed' => t('لم تُرسل الرسالة الخاصة:', 'The private message was not sent:'),
        'unsure' => t('لم تؤكد ميتا وصول الرسالة الخاصة:', 'Meta did not confirm the private message:'),
        _ => t('رسالة خاصة:', 'Private message:'),
      }),
      Auto(text),
    ]),
  );
}
