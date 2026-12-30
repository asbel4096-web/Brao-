import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../core/theme.dart';
import '../ui/charts.dart';
import '../ui/comment_card.dart';
import '../ui/widgets.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider), o = ref.watch(jsonProvider('${a.base}/overview')).value;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(body: Scroll(header: _Header(o), children: [Load('${a.base}/overview', every: const Duration(seconds: 60), (d) => _Body(d))])),
    );
  }
}

/// The used part of the month's comment limit. At 1, new comments get no reply at all.
double limitUsed(J o) {
  final max = o.m('plan').d('maxCommentsPerMonth');
  return max > 0 ? o.m('month').d('comments') / max : 0;
}

/// Says, at every moment, whether replies really go out.
(Tone, String) publishState(J o) {
  if (o.b('platformStopped')) return (Tone.bad, t('النشر موقوف من إدارة المنصة', 'Stopped by the platform'));
  if (o.b('emergencyStop')) return (Tone.bad, t('النشر موقوف', 'Publishing stopped'));
  if (!o.b('publishing')) return (Tone.wait, t('وضع التجربة: لا يُنشر شيء', 'Test mode: nothing is published'));
  if (!o.m('plan').b('usable')) return (Tone.wait, t('الاشتراك غير ساري', 'Subscription not active'));
  if (limitUsed(o) >= 1) return (Tone.bad, t('توقف الرد: انتهى حد الشهر', 'Replies stopped: monthly limit reached'));
  return (Tone.ok, t('الرد التلقائي يعمل', 'Automatic replies are on'));
}

class _Header extends ConsumerWidget {
  const _Header(this.o);
  final J? o;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider), s = o == null ? null : publishState(o!), stopped = o?.b('emergencyStop') ?? false, white = context.text.bodyMedium!.copyWith(color: Colors.white);
    final dot = switch (s?.$1) { Tone.ok => const Color(0xFF34D399), Tone.wait => const Color(0xFFFBBF24), Tone.bad => const Color(0xFFFB7185), _ => Colors.white54 };
    return Container(
      decoration: const BoxDecoration(gradient: headerGradient, borderRadius: BorderRadius.vertical(bottom: Radius.circular(28))), padding: EdgeInsets.fromLTRB(20, MediaQuery.paddingOf(context).top + 18, 20, 22),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(t('رد براتشو', 'Bratsho Reply'), style: context.text.bodySmall!.copyWith(color: const Color(0xFFBDD0FF))), Text(a.tenant?.s('name') ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.headlineSmall!.copyWith(color: Colors.white))])),
          if (a.tenants.length > 1) IconButton(tooltip: t('اختر النشاط', 'Choose the business'), color: Colors.white, icon: const Icon(LucideIcons.chevronsUpDown), onPressed: () => chooseBusiness(context, ref)),
        ]),
        const SizedBox(height: 16),
        Wrap(spacing: 12, runSpacing: 12, alignment: WrapAlignment.spaceBetween, crossAxisAlignment: WrapCrossAlignment.center, children: [
          Row(mainAxisSize: MainAxisSize.min, children: [Container(width: 10, height: 10, decoration: BoxDecoration(color: dot, shape: BoxShape.circle)), const SizedBox(width: 10), Flexible(child: Text(s?.$2 ?? '', style: white.copyWith(fontWeight: FontWeight.w700)))]),
          if (o != null && a.can(stopped ? 'tenant_admin' : 'moderator'))
            FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: stopped ? const Color(0xFFF97316) : Colors.white.withValues(alpha: 0.16), foregroundColor: stopped ? const Color(0xFF0B1020) : Colors.white, minimumSize: const Size(48, 44)),
              icon: Icon(stopped ? LucideIcons.play : LucideIcons.octagonPause, size: 18), label: Text(stopped ? t('استئناف النشر', 'Resume') : t('إيقاف النشر', 'Stop')), onPressed: () => _ask(context, ref, stopped),
            ),
        ]),
      ]),
    );
  }

  Future<void> _ask(BuildContext context, WidgetRef ref, bool stopped) => confirm(
    context, danger: !stopped, title: stopped ? t('استئناف النشر؟', 'Resume publishing?') : t('إيقاف كل الردود الآن؟', 'Stop all replies now?'), yes: stopped ? t('استئناف النشر', 'Resume publishing') : t('إيقاف النشر', 'Stop publishing'),
    text: stopped ? t('سيعود كل حساب إلى وضعه السابق. الردود التي توقفت تبقى في قائمة المراجعة.', 'Every account returns to its own mode. Held replies stay in the review list.') : t('لن يُنشر أي رد من أي حساب. التعليقات تستمر في الوصول وتنتظر المراجعة.', 'No reply will be published from any account. Comments keep arriving and wait for review.'),
    onYes: (_) async {
      await ref.read(apiProvider).patch('${ref.read(appProvider).base}/settings', {'emergencyStop': !stopped});
      reload(ref);
    },
  );
}

Future<void> chooseBusiness(BuildContext context, WidgetRef ref) async {
  final a = ref.read(appProvider);
  final id = await showModalBottomSheet<String>(context: context, useSafeArea: true, isScrollControlled: true, useRootNavigator: true, builder: (x) => SafeArea(child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [for (final v in a.tenants) ListTile(title: Text(v.s('name'), style: x.text.bodyLarge), selected: v.s('id') == a.tenant?.s('id'), trailing: v.s('id') == a.tenant?.s('id') ? const Icon(LucideIcons.check) : null, onTap: () => Navigator.pop(x, v.s('id')))]))));
  if (id != null) await ref.read(appProvider.notifier).choose(id);
}

class _Body extends ConsumerWidget {
  const _Body(this.o);
  final J o;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider), m = o.m('month'), accounts = o.list('accounts'), broken = accounts.where((x) => x.s('status') == 'needs_reconnect').map((x) => x.s('name')).join(comma), pending = o.d('pending').toInt();
    Widget figure(String label, String value, [String? to]) => Material(
      color: context.c.surface, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: context.c.line)), clipBehavior: Clip.antiAlias,
      child: InkWell(onTap: to == null ? null : () => context.go(to), child: Padding(padding: const EdgeInsets.all(14), child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Muted(label), Text(value, style: context.text.headlineSmall)]))),
    );
    final cells = [
      figure(t('تعليقات وصلت', 'Comments received'), n(m.d('comments')), '/comments?show=all'), figure(t('ردود تلقائية', 'Automatic replies'), n(m.d('autoReplies')), '/comments?show=published'),
      figure(t('ردود وافقت عليها', 'Replies you approved'), n(m.d('approvedReplies'))), figure(t('فشل نشرها الآن', 'Failed now'), n(o.d('failed')), '/comments?show=failed'),
      figure(t('مرات الذكاء الاصطناعي', 'AI calls'), n(m.d('aiCalls'))), figure(t('تكلفة الذكاء الاصطناعي', 'AI cost'), usd(m.d('aiMicros'))),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (o.b('emergencyStop') || o.b('platformStopped')) Notice(t('لن يُنشر أي رد حتى تستأنف النشر. التعليقات تستمر في الوصول.', 'No reply goes out until publishing is resumed. Comments keep arriving.'), tone: Tone.bad),
      if (!o.b('publishing')) Notice(t('الخادم في وضع التجربة: نقرأ التعليقات ونجهز الردود، لكن لا يُنشر شيء على فيسبوك أو انستغرام.', 'The server is in test mode: comments are read and replies are prepared, but nothing is published to Facebook or Instagram.'), tone: Tone.wait),
      if (limitUsed(o) >= 1) Notice(t('انتهى حد الباقة لهذا الشهر، لذلك لا يُرد على التعليقات الجديدة. يلزم رفع الحد.', 'This month\'s comment limit is used up, so new comments get no reply. The limit must be raised.'), tone: Tone.bad)
      else if (limitUsed(o) >= 0.8) Notice(t('اقترب حد تعليقات هذا الشهر من الاكتمال. عند اكتماله يتوقف الرد.', 'This month\'s comment limit is almost used up. Replies stop when it is reached.'), tone: Tone.wait),
      if (broken.isNotEmpty) Notice(t('توقف الرد لأن الربط انتهى: $broken', 'Replies stopped because the connection expired: $broken'), tone: Tone.bad, action: OutlinedButton(onPressed: () => context.go('/accounts'), child: Text(t('إعادة الربط', 'Reconnect')))),
      if (accounts.isEmpty) Section(children: [Empty(t('ابدأ بربط صفحة أو حساب', 'Start by connecting a Page or account'), t('بعد الربط تصل التعليقات الجديدة هنا مباشرة.', 'New comments then arrive here directly.'), icon: LucideIcons.link2, action: FilledButton(onPressed: () => context.go('/accounts'), child: Text(t('ربط حساب', 'Connect an account'))))]),
      if (pending > 0) ...[
        Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [Expanded(flex: 3, child: Text(t(pending == 1 ? 'تعليق واحد ينتظر موافقتك' : pending == 2 ? 'تعليقان ينتظران موافقتك' : pending < 11 ? '${n(pending)} تعليقات تنتظر موافقتك' : '${n(pending)} تعليقاً ينتظر موافقتك', '${n(pending)} ${pending == 1 ? 'comment is' : 'comments are'} waiting for you'), style: context.text.titleLarge)), if (pending > 2) Flexible(flex: 2, child: TextButton(onPressed: () => context.go('/comments?show=pending'), child: Text(t('عرض الكل', 'Show all'))))])),
        Load('${a.base}/comments?processingStatus=awaiting_review', rows: 1, (d) => Column(children: [for (final c in d.list('comments').take(2)) CommentCard(c, key: ValueKey(c.s('id')), child: Review(c, key: ValueKey(c.s('updatedAt'))))])),
      ],
      Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(t('هذا الشهر', 'This month'), style: context.text.titleLarge)),
      LayoutBuilder(builder: (_, box) {
        final per = box.maxWidth > 560 ? 3 : 2, w = (box.maxWidth - 10 * (per - 1)) / per;
        return Wrap(spacing: 10, runSpacing: 10, children: [for (final c in cells) ConstrainedBox(constraints: BoxConstraints(minHeight: 92, minWidth: w, maxWidth: w), child: c)]);
      }),
      const SizedBox(height: 14),
      Section(title: t('آخر 14 يوماً', 'Last 14 days'), children: [Columns(title: t('الردود المنشورة كل يوم', 'Replies published each day'), series: [t('تلقائية', 'Automatic'), t('بموافقة شخص', 'Approved by a person')], format: (v) => v % 1 == 0 ? n(v) : '', rows: [for (final d in o.list('days')) (label: day(d.s('key')), values: [d.d('autoReplies').toDouble(), d.d('approvedReplies').toDouble()])])]),
      if (accounts.isNotEmpty)
        Section(title: t('تعليقات كل حساب هذا الشهر', 'Comments by account this month'), children: [
          for (final x in accounts)
            Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Row(children: [
              PlatformIcon(x.s('platform')), const SizedBox(width: 10), Expanded(flex: 3, child: Text(x.s('name'), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.bodyMedium)), const SizedBox(width: 8), Text(n(m.m('account').d(x.s('id'))), style: context.text.titleSmall), const SizedBox(width: 8),
              Flexible(flex: 2, child: Tag(x.s('status') != 'active' ? pick(accountStatusL[x.s('status')]) : x.b('automationEnabled') ? pick(modeL[x.s('mode')]) : t('الرد متوقف', 'Replies off'), tone: x.s('status') == 'active' ? Tone.ok : x.s('status') == 'needs_reconnect' ? Tone.bad : Tone.plain)),
            ])),
        ]),
    ]);
  }
}
