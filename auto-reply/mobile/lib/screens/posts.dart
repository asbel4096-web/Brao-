import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/widgets.dart';
import 'comments.dart';
import 'post_tools.dart';

class PostsScreen extends ConsumerStatefulWidget {
  const PostsScreen({super.key});
  @override
  ConsumerState<PostsScreen> createState() => _PostsScreenState();
}

class _PostsScreenState extends ConsumerState<PostsScreen> {
  static const _none = {'platform': '', 'accountId': '', 'state': '', 'template': '', 'kind': '', 'from': '', 'to': ''}, _step = 30;
  Map<String, String> _f = _none;
  String _q = '', _tried = '';
  int _limit = _step;
  bool _picking = false, _syncing = false;
  final Set<String> _picked = {};
  List<J> _older = [], _failed = [];

  Future<void> _sync({List<J>? older}) async {
    final base = ref.read(appProvider).base;
    if (mounted) setState(() => _syncing = true);
    try {
      final rows = (await ref.read(apiProvider).post('$base/posts/sync', {'older': ?older})).list('results');
      if (!mounted || base != ref.read(appProvider).base) return;
      setState(() {
        _failed = [for (final x in rows) if (x.s('error').isNotEmpty) x];
        _older = [for (final x in rows) if (x.s('next').isNotEmpty) {'accountId': x.s('accountId'), 'after': x.s('next')}];
      });
      reload(ref);
    } finally {
      if (mounted) setState(() => _syncing = false);
    }
  }

  /// Posts are read from the platforms when the screen opens, unless that happened a few minutes ago.
  void _first(J d, AppState a) {
    if (_tried == a.base) return;
    _tried = a.base;
    _older = []; _failed = []; _picked.clear(); _picking = false; _f = _none;
    final old = DateTime.now().subtract(const Duration(minutes: 15));
    if (!a.can('moderator') || !d.list('accounts').any((x) => x.s('status') == 'active' && !(DateTime.tryParse(x.s('syncedAt'))?.isAfter(old) ?? false))) return;
    WidgetsBinding.instance.addPostFrameCallback((_) => _sync().catchError((Object e) => toast(errorText(e), bad: true)));
  }

  bool _match(J p, List<String> words) {
    final own = switch (p['enabled']) { null => 'account', true => 'on', _ => 'off' }, at = libya(p['publishedAt']), key = at == null ? '' : dayKey(at), text = plainText(p.s('text'));
    bool same(String k, String v) => _f[k]!.isEmpty || _f[k] == v;
    return same('platform', p.s('platform')) && same('accountId', p.s('accountId')) && same('kind', p.s('kind')) && same('state', own) && same('template', p.b('hasTemplate') ? 'yes' : 'no')
        && (_f['from']!.isEmpty || key.isNotEmpty && key.compareTo(_f['from']!) >= 0) && (_f['to']!.isEmpty || key.isNotEmpty && key.compareTo(_f['to']!) <= 0) && words.every(text.contains);
  }

  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), admin = a.can('tenant_admin'), path = '${a.base}/posts', d = ref.watch(jsonProvider(path)).value;
    if (d != null) _first(d, a);
    final words = plainText(_q).split(' ').where((x) => x.isNotEmpty).toList(), posts = d?.list('posts') ?? [], rows = [for (final p in posts) if (_match(p, words)) p], used = _f.values.where((v) => v.isNotEmpty).length;
    // What a filter hides cannot stay selected: an action must only reach posts the person can see in the list.
    final seen = {for (final r in rows) r.s('id')};
    _picked.removeWhere((x) => !seen.contains(x));
    final ids = _picked.toList(), all = rows.isNotEmpty && ids.length == rows.length;
    Future<void> many(bool on) => inParts(ids, (part) => ref.read(apiProvider).patch(path, {'ids': part, 'settings': {'enabled': on}}));
    void saved() => reload(ref);

    return Screen(
      title: _picking ? t('محدد ${n(ids.length)}', '${n(ids.length)} selected') : t('المنشورات والردود', 'Posts and replies'),
      actions: _picking
          ? [TextButton(onPressed: () => setState(() => all ? _picked.clear() : _picked.addAll(seen)), child: Text(all ? t('إلغاء الكل', 'Clear') : t('تحديد الكل', 'Select all'))), IconButton(tooltip: t('إنهاء التحديد', 'Stop selecting'), icon: const Icon(LucideIcons.x), onPressed: () => setState(() { _picking = false; _picked.clear(); }))]
          : [
              if (admin && rows.isNotEmpty) IconButton(tooltip: t('تحديد عدة منشورات', 'Select several posts'), icon: const Icon(LucideIcons.listChecks), onPressed: () => setState(() => _picking = true)),
              if (d != null) IconButton(tooltip: t('تصفية', 'Filters'), icon: used > 0 ? Badge(label: Text('$used'), child: const Icon(LucideIcons.slidersHorizontal)) : const Icon(LucideIcons.slidersHorizontal), onPressed: () => _filters(d.list('accounts'))),
            ],
      bottom: !_picking || ids.isEmpty ? null : Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        FilledButton(onPressed: () => openPage<void>(context, BulkPage(ids)), child: Text(t('قالب وإعدادات', 'Template and settings'))), const SizedBox(height: 8),
        Row(children: [
          Expanded(child: Go(t('تشغيل', 'Switch on'), () => many(true), kind: Kind.plain, wide: true, after: saved, done: t('شُغّل الرد لعدد ${n(ids.length)} من المنشورات.', 'Switched on for ${n(ids.length)} posts.'))), const SizedBox(width: 8),
          Expanded(child: Go(t('إيقاف', 'Switch off'), () => many(false), kind: Kind.plain, wide: true, after: saved, done: t('أُوقف الرد لعدد ${n(ids.length)} من المنشورات.', 'Switched off for ${n(ids.length)} posts.'))),
        ]),
        TextButton.icon(icon: const Icon(LucideIcons.undo2, size: 18), label: Text(t('إعادة لإعدادات الحساب', "Back to the account's settings")), onPressed: () => confirm(context, danger: true,
          title: t('إعادة ${n(ids.length)} من المنشورات إلى إعدادات الحساب؟', "Return ${n(ids.length)} posts to the account's settings?"), yes: t('حذف الإعدادات الخاصة', 'Delete own settings'),
          text: t('يُحذف قالب كل منشور محدد وإعداداته وعداد ردوده، ويعود للعمل حسب إعدادات حسابه. لا يمكن التراجع عن ذلك.', "Each selected post loses its template, settings and reply count, and works by its account's settings again. This cannot be undone."),
          onYes: (_) async { await inParts(ids, (part) => ref.read(apiProvider).patch(path, {'ids': part, 'reset': true})); saved(); })),
      ]),
      children: [
        Load(path, (d) {
          final accounts = d.list('accounts');
          if (accounts.isEmpty) return Empty(t('لا يوجد حساب مفعّل', 'No account is switched on'), t('اربط صفحة فيسبوك أو حساب انستغرام وفعّله، وستظهر منشوراته هنا.', 'Connect and switch on a Facebook Page or Instagram account. Its posts then appear here.'), icon: LucideIcons.newspaper, action: FilledButton(onPressed: () => context.go('/accounts'), child: Text(t('ربط حساب', 'Connect an account'))));
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            TextBox('', _q, (v) => setState(() { _q = v; _limit = _step; }), icon: LucideIcons.search, placeholder: t('ابحث في المنشورات', 'Search posts'), onDone: () {}),
            if (!_picking) Padding(padding: const EdgeInsets.only(bottom: 12), child: Wrap(spacing: 8, runSpacing: 8, children: [
              if (a.can('moderator')) Go(t('تحديث المنشورات', 'Update posts'), _syncing ? null : () => _sync(), kind: Kind.plain, icon: LucideIcons.refreshCw, done: t('حُدّثت المنشورات.', 'Posts updated.')),
              OutlinedButton.icon(icon: const Icon(LucideIcons.fileText, size: 18), label: Text(t('القوالب الافتراضية', 'Default templates')), onPressed: () => context.push('/templates')),
            ])),
            if (_syncing) const Padding(padding: EdgeInsets.only(bottom: 12), child: LinearProgressIndicator()),
            for (final x in _failed) Notice(x.s('error') == 'reconnect' ? t('لا يمكن قراءة منشورات ${x.s('name')}. أعد ربط الحساب.', 'The posts of ${x.s('name')} cannot be read. Reconnect the account.') : t('لم ترسل المنصة منشورات ${x.s('name')}. حاول بعد قليل.', 'The platform did not send the posts of ${x.s('name')}. Try again shortly.'), tone: Tone.bad),
            for (final x in accounts) if (!x.b('automationEnabled')) Notice(t('الرد التلقائي متوقف لكل حساب ${x.s('name')}، فتنتظر ردود جميع منشوراته موافقتك حتى تعيد تشغيله من إعدادات الحساب.', 'Automatic replies are off for the whole account ${x.s('name')}, so replies on all its posts wait for you until you switch it on in the account settings.'), tone: Tone.wait),
            if (rows.isEmpty) posts.isEmpty ? Empty(t('لا توجد منشورات بعد', 'No posts yet'), t('اضغط «تحديث المنشورات» لجلبها من حساباتك.', 'Press “Update posts” to read them from your accounts.'), icon: LucideIcons.newspaper) : Empty(t('لا توجد نتائج', 'No results'), t('جرب كلمة أخرى أو امسح التصفية.', 'Try another word or clear the filters.'), icon: LucideIcons.search)
            else Padding(padding: const EdgeInsets.only(bottom: 8), child: Muted(t('${n(rows.length)} منشور', '${n(rows.length)} posts'))),
            for (final p in rows.take(_limit)) _Post(p, key: ValueKey(p.s('id')), picked: _picking ? _picked.contains(p.s('id')) : null, onTap: () => _picking ? _toggle(p.s('id')) : context.push('/post/${p.s('id')}'), onHold: !admin ? null : () => setState(() { _picking = true; _picked.add(p.s('id')); })),
            if (rows.length > _limit) OutlinedButton(onPressed: () => setState(() => _limit += _step), child: Text(t('عرض المزيد', 'Show more')))
            else if (_older.isNotEmpty) Go(t('جلب منشورات أقدم', 'Read older posts'), _syncing ? null : () => _sync(older: _older), kind: Kind.plain, wide: true),
            Padding(padding: const EdgeInsets.only(top: 20), child: Muted(t('تيك توك: غير متصل بعد. إدارة تعليقاته رسمياً تحتاج موافقة TikTok على طلب «Accounts API» باسم نشاطك، وبعدها تظهر فيديوهاته هنا.', "TikTok is not connected yet. Managing its comments officially needs TikTok's approval of an Accounts API application in your business's name. Its videos will appear here after that."))),
          ]);
        }),
      ],
    );
  }

  void _toggle(String id) => setState(() => _picked.contains(id) ? _picked.remove(id) : _picked.add(id));

  Future<void> _filters(List<J> accounts) async {
    final all = t('الكل', 'All');
    final f = await openPage<Map<String, String>>(context, FilterPage(_f, _none, (f, set) => [
      Pick(t('المنصة', 'Platform'), f['platform']!, options(platformL), (v) => set('platform', v)),
      Pick(t('الحساب', 'Account'), f['accountId']!, {'': all, for (final x in accounts) x.s('id'): '${x.s('name')} (${pick(platformL[x.s('platform')])})'}, (v) => set('accountId', v)),
      Pick(t('حالة الرد', 'Reply status'), f['state']!, {'': all, 'on': t('يعمل', 'On'), 'off': t('متوقف', 'Off'), 'account': t('يتبع الحساب', 'Follows the account')}, (v) => set('state', v)),
      Pick(t('قالب خاص', 'Own template'), f['template']!, {'': all, 'yes': t('له قالب', 'Has one'), 'no': t('بلا قالب', 'Has none')}, (v) => set('template', v)),
      Pick(t('نوع المنشور', 'Post type'), f['kind']!, options(postKindL), (v) => set('kind', v)),
      DayPick(t('نُشر من', 'Published from'), f['from']!, (v) => set('from', v)), DayPick(t('نُشر حتى', 'Published until'), f['to']!, (v) => set('to', v)),
    ]));
    if (f != null && mounted) setState(() { _f = f; _limit = _step; });
  }
}

class PostThumb extends ConsumerWidget {
  const PostThumb(this.p, {super.key, this.size = 72});
  final J p;
  final double size;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final kind = p.s('kind'), film = kind == 'video' || kind == 'reel', icon = film ? LucideIcons.film : kind == 'text' || kind == 'link' ? LucideIcons.fileText : LucideIcons.image;
    final bytes = p.b('hasImage') ? ref.watch(pictureProvider('${ref.watch(appProvider.select((s) => s.base))}/posts/${p.s('id')}/image')).value : null;
    return ExcludeSemantics(child: ClipRRect(borderRadius: BorderRadius.circular(12), child: Container(width: size, height: size, color: context.c.soft, child: bytes == null ? Icon(icon, color: context.c.link) : Stack(fit: StackFit.expand, children: [
      Image.memory(bytes, fit: BoxFit.cover, gaplessPlayback: true, cacheWidth: (size * MediaQuery.devicePixelRatioOf(context)).round(), errorBuilder: (_, _, _) => Icon(icon, color: context.c.link)),
      if (film) PositionedDirectional(bottom: 4, end: 4, child: Container(padding: const EdgeInsets.all(3), decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(6)), child: const Icon(LucideIcons.film, size: 13, color: Colors.white))),
    ]))));
  }
}

class _Post extends StatelessWidget {
  const _Post(this.p, {super.key, required this.picked, required this.onTap, required this.onHold});
  final J p;
  final bool? picked;
  final VoidCallback onTap;
  final VoidCallback? onHold;
  @override
  Widget build(BuildContext context) {
    final facts = [if (p['publishedAt'] != null) date(p['publishedAt']), if (p.s('kind').isNotEmpty) pick(postKindL[p.s('kind')]), if (p['commentsCount'] != null) t('${n(p.d('commentsCount'))} تعليق', '${n(p.d('commentsCount'))} comments')].join(comma);
    final (state, tone) = p['enabled'] == false ? (t('الرد متوقف', 'Replies off'), Tone.bad) : p.b('requireApproval') ? (t('بموافقتك', 'With approval'), Tone.wait) : p['enabled'] == true ? (t('الرد التلقائي يعمل', 'Automatic replies on'), Tone.ok) : (t('يتبع الحساب', 'Follows the account'), Tone.plain);
    final level = switch (p.s('templateLevel')) { 'post' => t('قالب خاص', 'Own template'), 'account' => t('قالب الحساب', 'Account template'), _ => t('القالب العام', 'General template') };
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Semantics(
        button: true, checked: picked,
        child: Material(
          color: picked == true ? context.c.soft : context.c.surface, clipBehavior: Clip.antiAlias, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: picked == true ? context.c.brand : context.c.line)),
          child: InkWell(onTap: onTap, onLongPress: onHold, child: Padding(padding: const EdgeInsets.all(12), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (picked != null) Padding(padding: const EdgeInsetsDirectional.only(end: 10, top: 24), child: Icon(picked! ? LucideIcons.squareCheckBig : LucideIcons.square, color: picked! ? context.c.link : context.c.muted)),
            PostThumb(p), const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Auto(p.s('text').trim().isEmpty ? t('بلا نص', 'No text') : p.s('text').trim(), lines: 2, style: context.text.titleSmall), const SizedBox(height: 4),
              Row(children: [PlatformIcon(p.s('platform'), size: 15), const SizedBox(width: 6), Expanded(child: Text(p.s('accountName'), maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.bodySmall))]),
              Muted(facts), const SizedBox(height: 8), Wrap(spacing: 6, runSpacing: 6, children: [Tag(state, tone: tone), Tag(level, tone: p.s('templateLevel') == 'post' ? Tone.blue : Tone.plain)]),
            ])),
          ]))),
        ),
      ),
    );
  }
}
