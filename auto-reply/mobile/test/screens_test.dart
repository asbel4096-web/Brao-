import 'package:bratsho_auto_reply/core/app.dart';
import 'package:bratsho_auto_reply/core/i18n.dart';
import 'package:bratsho_auto_reply/core/labels.dart';
import 'package:bratsho_auto_reply/router.dart';
import 'package:bratsho_auto_reply/screens/post_tools.dart';
import 'package:bratsho_auto_reply/screens/rules.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fake.dart';

const pages = ['/home', '/comments?show=all', '/comments?show=pending', '/comments?show=failed', '/posts', '/accounts', '/more', '/comment/c3?name=x', '/post/p1', '/account/facebook_1', '/log', '/templates', '/rules', '/ai', '/analytics', '/usage', '/plans', '/team', '/security', '/settings', '/platform', '/legal/privacy', '/legal/terms'];

/// An overflow or any other drawing error fails the test by itself.
void main() {
  for (final (lang, dark, text) in [('ar', false, 1.0), ('en', true, 1.0), ('ar', true, 1.6), ('en', false, 1.6)]) {
    testWidgets('every screen draws: $lang, ${dark ? 'dark' : 'light'}, text $text', (t) async {
      final c = await open(t, FakeServer(), lang: lang, dark: dark, text: text);
      for (final p in pages) {
        c.read(routerProvider).go(p);
        await settle(t);
        expect(t.takeException(), isNull, reason: p);
        for (final e in ['server_error', 'not_found', 'forbidden', 'offline']) { expect(find.text(pick(errorL[e])), findsNothing, reason: '$p did not load: $e'); }
        final list = find.byType(Scrollable).hitTestable();
        for (var i = 0; i < 12 && list.evaluate().isNotEmpty; i++) { await t.drag(list.first, const Offset(0, -500), warnIfMissed: false); await t.pump(const Duration(milliseconds: 60)); }
        expect(t.takeException(), isNull, reason: '$p, scrolled');
        expect(Directionality.of(t.element(find.byType(Scaffold).last)), lang == 'ar' ? TextDirection.rtl : TextDirection.ltr);
      }
      for (final page in <Widget>[const RulePage(null), const BulkPage(['p1']), const CopyPage('p1')]) {
        c.read(routerProvider).routerDelegate.navigatorKey.currentState!.push(MaterialPageRoute<void>(builder: (_) => page));
        await settle(t);
        expect(t.takeException(), isNull, reason: '${page.runtimeType}');
      }
      await close(t);
    });
  }

  testWidgets('a wide tablet draws too', (t) async {
    final c = await open(t, FakeServer(), size: const Size(1024, 768));
    for (final p in pages) {
      c.read(routerProvider).go(p);
      await settle(t);
      expect(t.takeException(), isNull, reason: p);
    }
    await close(t);
  });

  testWidgets('a viewer sees the numbers but no way to change anything', (t) async {
    final server = FakeServer(role: 'viewer', superAdmin: false), c = await open(t, server);
    expect(find.text('إيقاف النشر'), findsNothing);
    for (final (p, hidden) in [('/comments?show=pending', 'نشر الرد'), ('/accounts', 'فصل'), ('/rules', 'تعديل'), ('/more', 'الأمان'), ('/ai', 'حفظ الحدود'), ('/settings', 'حفظ المعلومات'), ('/post/p1', 'حفظ إعدادات المنشور')]) {
      c.read(routerProvider).go(p);
      await settle(t);
      expect(find.text(hidden), findsNothing, reason: p);
    }
    c.read(routerProvider).go('/platform');
    await settle(t);
    expect(find.text('هذه الصفحة لإدارة المنصة فقط.'), findsOneWidget);
    expect(server.writes.where((w) => !w.$2.startsWith('/v1/')), isEmpty);
    await close(t);
  });

  testWidgets('changing the language turns the screen around at once', (t) async {
    final c = await open(t, FakeServer());
    expect(find.text('هذا الشهر'), findsOneWidget);
    await c.read(appProvider.notifier).setLang('en');
    await settle(t);
    expect(find.text('This month'), findsOneWidget);
    expect(find.text('هذا الشهر'), findsNothing);
    expect(Directionality.of(t.element(find.byType(NavigationBar))), TextDirection.ltr);
    await close(t);
  });
}
