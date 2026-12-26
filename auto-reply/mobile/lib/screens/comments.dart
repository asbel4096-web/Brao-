import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/comment_card.dart';
import '../ui/widgets.dart';

Map<String, String> options(Map<String, L> l) => {'': t('الكل', 'All'), for (final e in l.entries) e.key: pick(e.value)};

class CommentsScreen extends ConsumerStatefulWidget {
  const CommentsScreen({super.key, required this.show});
  final String show;
  @override
  ConsumerState<CommentsScreen> createState() => _CommentsScreenState();
}

class _CommentsScreenState extends ConsumerState<CommentsScreen> {
  static const _none = {'platform': '', 'accountId': '', 'intent': '', 'approvalStatus': '', 'processingStatus': '', 'from': '', 'to': ''};
  Map<String, String> _f = _none;
  String _q = '', _for = '';
  Timer? _typing;
  List<J> _more = [];
  String? _next;
  bool _paged = false;

  @override
  void dispose() {
    _typing?.cancel();
    super.dispose();
  }

  void _reset() { _more = []; _next = null; _paged = false; }

  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), tab = widget.show, status = switch (tab) { 'pending' => 'awaiting_review', 'published' => 'published', 'failed' => 'failed', _ => '' };
    final all = {..._f, if (_q.isNotEmpty) 'q': _q, if (status.isNotEmpty) 'processingStatus': status}..removeWhere((_, v) => v.isEmpty);
    final path = '${a.base}/comments${all.isEmpty ? '' : '?${Uri(queryParameters: all).query}'}';
    if (path != _for) { _for = path; _reset(); }
    final used = _f.entries.where((e) => e.value.isNotEmpty && !(status.isNotEmpty && e.key == 'processingStatus')).length;
    final pending = ref.watch(jsonProvider('${a.base}/overview')).value?.d('pending').toInt() ?? 0;
    return Screen(title: t('التعليقات', 'Comments'), actions: [
      IconButton(tooltip: t('تصفية', 'Filters'), icon: used > 0 ? Badge(label: Text('$used'), child: const Icon(LucideIcons.slidersHorizontal)) : const Icon(LucideIcons.slidersHorizontal), onPressed: () => _filters(status.isNotEmpty)),
    ], children: [
      Segments(tab == 'failed' ? 'failed' : tab, {'pending': t('بانتظارك', 'Waiting'), 'all': t('الكل', 'All'), 'published': t('المنشورة', 'Published'), if (tab == 'failed') 'failed': t('فشلت', 'Failed')}, (v) => context.go('/comments?show=$v'), badge: {'pending': pending}),
      TextBox('', _q, (v) { _typing?.cancel(); _typing = Timer(const Duration(milliseconds: 400), () { if (mounted) setState(() => _q = v.trim()); }); }, icon: LucideIcons.search, placeholder: t('ابحث بكلمة كاملة من التعليق', 'Search for a whole word'), max: 100, onDone: () {}),
      Load(path, key: ValueKey(path), every: const Duration(seconds: 20), (d) {
        final first = d.list('comments'), ids = {for (final c in first) c.s('id')}, rows = [...first, ..._more.where((c) => !ids.contains(c.s('id')))], next = _paged ? _next : d['next'] as String?;
        if (rows.isEmpty) {
          if (used > 0 || _q.isNotEmpty) return Empty(t('لا توجد نتائج', 'No results'), t('جرب كلمة أخرى أو امسح التصفية. البحث يكون بكلمات كاملة.', 'Try another word or clear the filters. The search uses whole words.'), icon: LucideIcons.search);
          return switch (tab) {
            'pending' => Empty(t('لا توجد ردود تنتظرك', 'No replies are waiting'), t('تظهر هنا التعليقات التي تحتاج قرار شخص.', "Comments that need a person's decision appear here."), icon: LucideIcons.circleCheck),
            'published' => Empty(t('لم يُنشر أي رد بعد', 'No replies published yet'), t('يظهر الرد هنا بعد أن تؤكد ميتا نشره.', 'A reply appears here once Meta confirms it was published.')),
            'failed' => Empty(t('لا يوجد رد فشل نشره', 'No reply has failed'), t('إذا رفضت ميتا رداً يظهر هنا مع السبب.', 'If Meta refuses a reply, it appears here with the reason.'), icon: LucideIcons.circleCheck),
            _ => Empty(t('لم يصل أي تعليق بعد', 'No comments yet'), t('تصل التعليقات الجديدة بعد ربط حساب وتفعيله. التعليقات الأقدم من الربط لا تظهر.', 'New comments arrive once an account is connected and switched on. Comments from before that are not shown.'), action: FilledButton(onPressed: () => context.go('/accounts'), child: Text(t('ربط حساب', 'Connect an account')))),
          };
        }
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          for (final c in rows) CommentCard(c, key: ValueKey(c.s('id')), child: tab == 'pending' && c.s('processingStatus') == 'awaiting_review' ? Review(c, key: ValueKey(c.s('updatedAt'))) : null),
          if (next != null) Go(t('عرض تعليقات أقدم', 'Show older comments'), kind: Kind.plain, wide: true, () async {
            final p = await ref.read(apiProvider).get('$path${path.contains('?') ? '&' : '?'}before=${Uri.encodeQueryComponent(next)}');
            if (mounted && path == _for) setState(() { _more = [..._more, ...p.list('comments')]; _next = p['next'] as String?; _paged = true; });
          }),
        ]);
      }),
    ]);
  }

  Future<void> _filters(bool fixedStatus) async {
    final accounts = ref.read(jsonProvider('${ref.read(appProvider).base}/overview')).value?.list('accounts') ?? [];
    final f = await openPage<Map<String, String>>(context, FilterPage(_f, _none, (f, set) => [
      Pick(t('المنصة', 'Platform'), f['platform']!, options(platformL), (v) => set('platform', v)),
      Pick(t('الحساب', 'Account'), f['accountId']!, {'': t('الكل', 'All'), for (final x in accounts) x.s('id'): '${x.s('name')} (${pick(platformL[x.s('platform')])})'}, (v) => set('accountId', v)),
      Pick(t('نوع التعليق', 'Kind'), f['intent']!, options(intentL), (v) => set('intent', v)), Pick(t('الموافقة', 'Approval'), f['approvalStatus']!, options(approvalL), (v) => set('approvalStatus', v)),
      if (!fixedStatus) Pick(t('الحالة', 'Status'), f['processingStatus']!, options(processingL), (v) => set('processingStatus', v)),
      DayPick(t('من تاريخ', 'From'), f['from']!, (v) => set('from', v)), DayPick(t('إلى تاريخ', 'To'), f['to']!, (v) => set('to', v)),
    ]));
    if (f != null && mounted) setState(() => _f = f);
  }
}

class FilterPage extends StatefulWidget {
  const FilterPage(this.start, this.none, this.fields, {super.key});
  final Map<String, String> start, none;
  final List<Widget> Function(Map<String, String> f, void Function(String k, String v) set) fields;
  @override
  State<FilterPage> createState() => _FilterPageState();
}

class _FilterPageState extends State<FilterPage> {
  late Map<String, String> _f = {...widget.start};
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(t('تصفية', 'Filters')), actions: [TextButton(onPressed: () => setState(() => _f = {...widget.none}), child: Text(t('مسح التصفية', 'Clear filters')))]),
    body: ListView(padding: const EdgeInsets.all(16), children: [...widget.fields(_f, (k, v) => setState(() => _f = {..._f, k: v})), FilledButton(onPressed: () => Navigator.pop(context, _f), child: Text(t('عرض النتائج', 'Show results')))]),
  );
}
