import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/widgets.dart';
import 'home.dart';
import 'shell.dart';

class MoreScreen extends ConsumerWidget {
  const MoreScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider), app = ref.read(appProvider.notifier);
    Widget go(IconData i, String ar, String en, String to) => Item(i, t(ar, en), () => context.push(to));
    final admin = a.can('tenant_admin');
    return Screen(title: t('المزيد', 'More'), children: [
      Section(children: [
        Text(a.tenant?.s('name') ?? '', style: context.text.titleLarge), Text(a.user.s('email'), textDirection: TextDirection.ltr, textAlign: isArabic ? TextAlign.right : TextAlign.left, style: context.text.bodySmall!.copyWith(color: context.c.muted)), const SizedBox(height: 8),
        Align(alignment: AlignmentDirectional.centerStart, child: Tag(pick(roleL[a.role]), tone: Tone.blue)), if (a.tenants.length > 1) Item(LucideIcons.chevronsUpDown, t('تغيير النشاط', 'Switch business'), () => chooseBusiness(context, ref)),
      ]),
      if (a.superAdmin) Section(children: [go(LucideIcons.building2, 'لوحة الأدمن', 'Admin panel', '/platform')]),
      Section(title: t('الردود', 'Replies'), children: [
        go(LucideIcons.listChecks, 'القواعد', 'Rules', '/rules'), go(LucideIcons.bot, 'الذكاء الاصطناعي', 'AI settings', '/ai'), go(LucideIcons.fileText, 'القوالب الافتراضية', 'Default templates', '/templates'), go(LucideIcons.scrollText, 'سجل الردود', 'Reply log', '/log'), go(LucideIcons.chartColumn, 'التحليلات', 'Analytics', '/analytics'),
      ]),
      Section(title: t('الإدارة', 'Management'), children: [
        if (admin) go(LucideIcons.users, 'الفريق', 'Team', '/team'), go(LucideIcons.creditCard, 'الباقات', 'Plans', '/plans'), if (admin) go(LucideIcons.gauge, 'الاستهلاك والتكلفة', 'Usage and billing', '/usage'), if (admin) go(LucideIcons.shieldCheck, 'الأمان', 'Security', '/security'),
        go(LucideIcons.settings, 'إعدادات النشاط', 'Business settings', '/settings'),
      ]),
      Section(title: t('التطبيق', 'App'), children: [
        Pick(t('اللغة', 'Language'), a.lang, const {'ar': 'العربية', 'en': 'English'}, app.setLang),
        Pick(t('المظهر', 'Appearance'), a.mode.name, {'system': t('حسب الهاتف', 'As the phone is set'), 'light': t('فاتح', 'Light'), 'dark': t('داكن', 'Dark')}, (v) => app.setMode(ThemeMode.values.byName(v))),
        go(LucideIcons.fileText, 'سياسة الخصوصية', 'Privacy policy', '/legal/privacy'), go(LucideIcons.fileText, 'شروط الاستخدام', 'Terms of service', '/legal/terms'),
        Item(LucideIcons.scrollText, t('التراخيص', 'Licences'), () => showLicensePage(context: context, applicationName: t('رد براتشو', 'Bratsho Reply'))),
      ]),
      Section(title: t('حسابك', 'Your account'), children: [Go(t('تسجيل الخروج', 'Sign out'), () => app.signOut(), kind: Kind.plain, icon: LucideIcons.logOut, wide: true), const SizedBox(height: 8), const DeleteAccount()]),
    ]);
  }
}
