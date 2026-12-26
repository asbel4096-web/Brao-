import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/theme.dart';
import '../ui/widgets.dart';

/// The bar at the bottom, as in Bratsho Car.
class Shell extends ConsumerWidget {
  const Shell(this.shell, {super.key});
  final StatefulNavigationShell shell;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final base = ref.watch(appProvider.select((s) => s.base)), pending = ref.watch(jsonProvider('$base/overview')).value?.d('pending') ?? 0;
    NavigationDestination d(IconData i, String l, [num badge = 0]) => NavigationDestination(icon: badge > 0 ? Badge(label: Text(badge > 99 ? '99+' : '$badge'), child: Icon(i)) : Icon(i), label: l);
    return Scaffold(
      body: shell,
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(border: Border(top: BorderSide(color: context.c.line))),
        child: NavigationBar(
          selectedIndex: shell.currentIndex, onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
          destinations: [d(LucideIcons.house, t('الرئيسية', 'Home')), d(LucideIcons.messagesSquare, t('التعليقات', 'Comments'), pending), d(LucideIcons.newspaper, t('المنشورات', 'Posts')), d(LucideIcons.link2, t('الحسابات', 'Accounts')), d(LucideIcons.menu, t('المزيد', 'More'))],
        ),
      ),
    );
  }
}

/// The app's mark: a comment with its answer.
class Mark extends StatelessWidget {
  const Mark({super.key, this.size = 64});
  final double size;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: CustomPaint(size: Size.square(size), painter: const _MarkPainter()));
}

class _MarkPainter extends CustomPainter {
  const _MarkPainter();
  @override
  void paint(Canvas c, Size s) {
    c.scale(s.width / 32);
    c.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(0, 0, 32, 32), const Radius.circular(8)), Paint()..color = Colors.white);
    c.drawRect(const Rect.fromLTWH(7, 7, 17, 8), Paint()..color = const Color(0xFF1C389C));
    c.drawPath(Path()..moveTo(11, 18)..lineTo(11, 21)..quadraticBezierTo(11, 23, 13, 23)..lineTo(16, 23), Paint()..color = const Color(0xFF5C84F6)..style = PaintingStyle.stroke..strokeWidth = 2.4);
    c.drawRect(const Rect.fromLTWH(18, 20, 8, 6), Paint()..color = const Color(0xFFF97316));
  }

  @override
  bool shouldRepaint(_MarkPainter old) => false;
}

class StartScreen extends ConsumerWidget {
  const StartScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider);
    return Scaffold(
      body: Container(
        width: double.infinity, decoration: const BoxDecoration(gradient: headerGradient), padding: const EdgeInsets.all(28),
        child: SafeArea(child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          const Mark(size: 88), const SizedBox(height: 20), Text(t('رد براتشو', 'Bratsho Reply'), style: context.text.headlineMedium!.copyWith(color: Colors.white)), const SizedBox(height: 28),
          if (a.phase == Phase.failed) ...[
            Text(errorText(a.error), textAlign: TextAlign.center, style: context.text.bodyLarge!.copyWith(color: Colors.white)), const SizedBox(height: 20),
            FilledButton(style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: const Color(0xFF1C389C)), onPressed: ref.read(appProvider.notifier).retry, child: Text(t('حاول مرة أخرى', 'Try again'))),
            TextButton(style: TextButton.styleFrom(foregroundColor: Colors.white), onPressed: () => ref.read(appProvider.notifier).signOut(), child: Text(t('تسجيل الخروج', 'Sign out'))),
          ] else const SizedBox.square(dimension: 26, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2.5)),
        ])),
      ),
    );
  }
}

class NoBusinessScreen extends ConsumerWidget {
  const NoBusinessScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = ref.watch(appProvider), ok = a.user.b('emailVerified'), email = a.user.s('email');
    return Scaffold(
      body: SafeArea(child: Center(child: SingleChildScrollView(padding: const EdgeInsets.all(20), child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: Column(children: [
        Empty(ok ? t('حسابك غير مضاف إلى أي نشاط', 'Your account is not part of any business') : t('أكد بريدك الإلكتروني أولاً', 'Confirm your email first'),
          ok ? t('اطلب من صاحب النشاط أن يدعو $email، ثم سجل الدخول من جديد.', 'Ask the owner to invite $email, then sign in again.') : t('افتح رسالة التأكيد في بريدك، ثم سجل الدخول من جديد.', 'Open the confirmation message in your inbox, then sign in again.'), icon: LucideIcons.building2),
        if (a.superAdmin) Padding(padding: const EdgeInsets.only(bottom: 10), child: SizedBox(width: double.infinity, child: FilledButton(onPressed: () => context.push('/platform'), child: Text(t('إضافة أول عميل', 'Add the first customer'))))),
        Go(t('تسجيل الخروج', 'Sign out'), () => ref.read(appProvider.notifier).signOut(), kind: Kind.plain, wide: true), const SizedBox(height: 10),
        DeleteAccount(),
      ]))))),
    );
  }
}

/// Both stores require this inside the app.
class DeleteAccount extends ConsumerWidget {
  const DeleteAccount({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Item(LucideIcons.userX, t('حذف حسابي', 'Delete my account'), () async {
    final app = ref.read(appProvider.notifier);
    await confirm(context, danger: true, title: t('حذف حسابك نهائياً؟', 'Delete your account for good?'), yes: t('حذف حسابي', 'Delete my account'), says: (e) => errorText(e, person: true),
      text: t('تفقد الدخول إلى كل الأنشطة ويُحذف حسابك. لا يمكن التراجع عن ذلك. إذا كنت تستخدم الحساب نفسه في «براتشو كار» فلن يُحذف من هناك.', 'You lose access to every business and your account is deleted. This cannot be undone. If you use the same account in Bratsho Car, it is not deleted there.'),
      onYes: (_) async {
        final gone = await app.deleteAccount();
        toast(gone ? t('حُذف حسابك.', 'Your account is deleted.') : t('حُذف دخولك إلى هذا التطبيق. حسابك في براتشو كار باقٍ.', 'Your access to this app is deleted. Your Bratsho Car account remains.'));
      });
  }, danger: true);
}
