import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/widgets.dart';

class SecurityScreen extends ConsumerStatefulWidget {
  const SecurityScreen({super.key});
  @override
  ConsumerState<SecurityScreen> createState() => _SecurityScreenState();
}

class _SecurityScreenState extends ConsumerState<SecurityScreen> {
  String _name = '';
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), app = ref.read(appProvider.notifier), name = a.tenant?.s('name') ?? '';
    return Screen(title: t('الأمان', 'Security'), children: [
      Section(title: t('دخولك', 'Your sign-in'), note: t('إذا فقدت جهازاً أو شككت في أحد، اخرج من كل الأجهزة ثم غيّر كلمة سرك.', 'If you lost a device or suspect someone, sign out everywhere and then change your password.'), children: [
        Go(t('الخروج من كل الأجهزة', 'Sign out everywhere'), () => app.signOut(everywhere: true), kind: Kind.plain, wide: true), const SizedBox(height: 8),
        Go(t('أرسل رسالة تغيير كلمة السر', 'Send a password reset message'), () => ref.read(apiProvider).auth.resetPassword(a.user.s('email')), kind: Kind.plain, wide: true, done: t('أُرسلت الرسالة إلى بريدك.', 'The message was sent to your inbox.')),
        TextButton(onPressed: () => context.push('/team'), child: Text(t('من يملك الدخول؟', 'Who has access?'))),
      ]),
      Section(title: t('مفاتيح فيسبوك وانستغرام', 'Facebook and Instagram keys'), note: t('نحفظها مشفرة على الخادم ولا تظهر لأحد، ولا تصل إلى هذا التطبيق. عند فصل حساب يُحذف مفتاحه مباشرة.', 'They are stored encrypted on the server, shown to nobody and never sent to this app. Disconnecting an account deletes its key.'), children: [OutlinedButton(onPressed: () => context.go('/accounts'), child: Text(t('إدارة الحسابات', 'Manage accounts')))]),
      Section(title: t('سجل العمليات', 'Activity log'), note: t('آخر 100 عملية مهمة.', 'The last 100 important actions.'), children: [
        Load('${a.base}/logs', (d) => d.list('logs').isEmpty ? Muted(t('لا توجد عمليات بعد.', 'Nothing yet.')) : ConstrainedBox(constraints: const BoxConstraints(maxHeight: 420), child: ListView(shrinkWrap: true, primary: false, padding: EdgeInsets.zero, children: [
          for (final l in d.list('logs')) Container(padding: const EdgeInsets.symmetric(vertical: 9), decoration: BoxDecoration(border: Border(bottom: BorderSide(color: context.c.line))), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(actionL[l.s('action')] == null ? l.s('action') : pick(actionL[l.s('action')]), style: context.text.bodyMedium), Muted('\u2068${switch (l.s('by')) { 'meta' => t('ميتا', 'Meta'), 'platform' => t('إدارة المنصة', 'Platform'), final by => by }}\u2069$comma${time(l['at'])}'),
          ])),
        ]))),
      ]),
      if (a.can('tenant_owner')) Section(title: t('حذف كل البيانات', 'Delete all data'), note: t('يفصل كل الحسابات ويحذف التعليقات والردود المحفوظة والقواعد ومفاتيح الوصول. لا يمكن التراجع. الردود المنشورة تبقى على فيسبوك وانستغرام.', 'Disconnects every account and deletes the stored comments, replies, rules and access keys. This cannot be undone. Published replies stay on Facebook and Instagram.'), children: [
        TextBox(t('اكتب «$name» للتأكيد', 'Type “$name” to confirm'), _name, (v) => setState(() => _name = v), onDone: () {}),
        Go(t('حذف كل البيانات', 'Delete all data'), _name.trim() != name || name.isEmpty ? null : () => ref.read(apiProvider).delete('${a.base}/data', {'confirm': _name.trim()}), kind: Kind.danger, wide: true, done: t('حُذفت البيانات.', 'The data is deleted.'), after: () { reload(ref); context.go('/home'); }),
      ]),
    ]);
  }
}
