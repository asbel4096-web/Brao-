import 'dart:io';

import 'package:bratsho_auto_reply/core/api.dart';
import 'package:bratsho_auto_reply/core/app.dart';
import 'package:bratsho_auto_reply/core/labels.dart';
import 'package:bratsho_auto_reply/core/i18n.dart';
import 'package:bratsho_auto_reply/router.dart';
import 'package:bratsho_auto_reply/ui/widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fake.dart';

Finder button(String s) => find.ancestor(of: find.text(s), matching: find.byWidgetPredicate((w) => w is ButtonStyleButton)).hitTestable();
Future<void> press(WidgetTester t, String s) async {
  if (button(s).evaluate().isEmpty) await t.scrollUntilVisible(find.text(s).first, 250, scrollable: find.byType(Scrollable).hitTestable().first);
  await t.pump();
  await t.tap(button(s).first);
  await settle(t);
}

void expectSent(FakeServer s, String method, String path, Map<String, Object> body) {
  final (m, p, b) = s.writes.last;
  expect([m, p], [method, path]);
  expect(b, body);
}

void main() {
  testWidgets('signing in: a wrong password is explained, the right one opens the home screen', (t) async {
    final server = FakeServer();
    await open(t, server, signedIn: false);
    expect(find.text('نسيت كلمة السر'), findsOneWidget);
    await t.enterText(find.byType(TextField).at(0), 'owner@example.com');
    await t.enterText(find.byType(TextField).at(1), 'wrong');
    await press(t, 'تسجيل الدخول');
    expect(find.text('البريد أو كلمة السر غير صحيحة.'), findsOneWidget);
    await t.enterText(find.byType(TextField).at(1), 'right-password');
    await press(t, 'تسجيل الدخول');
    expect(find.text('هذا الشهر'), findsOneWidget);
    expect(server.calls.any((c) => c.$2 == '/api/app/session'), isTrue);
    await close(t);
  });

  testWidgets('stopping asks first, then tells the server', (t) async {
    final server = FakeServer();
    await open(t, server);
    await press(t, 'إيقاف النشر');
    expect(server.writes.where((c) => c.$2.endsWith('/settings')), isEmpty);
    await t.tap(find.descendant(of: find.byType(AlertDialog), matching: find.widgetWithText(FilledButton, 'إيقاف النشر')));
    await settle(t);
    expectSent(server, 'PATCH', '/api/t/demo/settings', {'emergencyStop': true});
    await close(t);
  });

  testWidgets('an edited reply is published with its new text', (t) async {
    final server = FakeServer(), c = await open(t, server);
    c.read(routerProvider).go('/comments?show=pending');
    await settle(t);
    await t.enterText(find.byType(TextField).at(1), 'رد جديد');
    await t.pump();
    await press(t, 'نشر الرد المعدل');
    expectSent(server, 'POST', '/api/t/demo/comments/c1', {'action': 'approve', 'reply': 'رد جديد'});
    await close(t);
  });

  testWidgets('a reply whose fate is unknown is not sent again before the person has checked', (t) async {
    final server = FakeServer(), c = await open(t, server);
    c.read(routerProvider).go('/comment/c3?name=x');
    await settle(t);
    expect(t.widget<ButtonStyleButton>(button('حاول مرة أخرى')).onPressed, isNull);
    await t.tap(find.text('فتحت المنشور والرد غير موجود'));
    await t.pump();
    await press(t, 'حاول مرة أخرى');
    expectSent(server, 'POST', '/api/t/demo/comments/c3', {'action': 'retry', 'confirmed': true});
    await close(t);
  });

  testWidgets('switching several posts reaches only those chosen', (t) async {
    final server = FakeServer(), c = await open(t, server);
    c.read(routerProvider).go('/posts');
    await settle(t);
    await t.tap(find.byTooltip('تحديد عدة منشورات'));
    await settle(t);
    await t.scrollUntilVisible(find.textContaining('p3'), 200, scrollable: find.byType(Scrollable).hitTestable().first);
    await t.tap(find.textContaining('p3'));
    await settle(t);
    await press(t, 'تشغيل');
    expectSent(server, 'PATCH', '/api/t/demo/posts', {'ids': ['p3'], 'settings': {'enabled': true}});
    await close(t);
  });

  testWidgets("saving a post refuses a placeholder that does not exist, and sends the post's own settings otherwise", (t) async {
    final server = FakeServer(), c = await open(t, server);
    c.read(routerProvider).go('/post/p1');
    await settle(t);
    await t.enterText(find.byType(TextField).first, 'أهلاً {nme}');
    await t.pump();
    await press(t, 'حفظ إعدادات المنشور');
    expect(server.writes.where((w) => w.$1 == 'PATCH'), isEmpty);
    await t.scrollUntilVisible(find.byType(TextField).first, -250, scrollable: find.byType(Scrollable).hitTestable().first);
    await t.enterText(find.byType(TextField).first, 'أهلاً {price}');
    await t.pump();
    await press(t, 'حفظ إعدادات المنشور');
    final (_, path, body) = server.writes.last;
    expect(path, '/api/t/demo/posts');
    expect(body['ids'], ['p1']);
    expect((body['settings'] as Map)['template'], 'أهلاً {price}');
    expect((body['settings'] as Map)['maxReplies'], 50);
    await close(t);
  });

  testWidgets('deleting the account asks first, then returns to the sign-in screen', (t) async {
    final server = FakeServer(), c = await open(t, server);
    c.read(routerProvider).go('/more');
    await settle(t);
    await t.scrollUntilVisible(find.text('حذف حسابي'), 300, scrollable: find.byType(Scrollable).hitTestable().first);
    await t.ensureVisible(find.text('حذف حسابي'));
    await settle(t);
    await t.tap(find.text('حذف حسابي'));
    await settle(t);
    await t.tap(find.descendant(of: find.byType(AlertDialog), matching: find.byType(FilledButton)));
    await settle(t);
    expectSent(server, 'DELETE', '/api/app/account', {'confirm': 'DELETE'});
    expect(find.text('نسيت كلمة السر'), findsOneWidget);
    await close(t);
  });

  testWidgets('a notification opens its screen; any other address is refused', (t) async {
    final c = await open(t, FakeServer());
    String here() => c.read(routerProvider).routerDelegate.currentConfiguration.uri.toString();
    c.read(openLaterProvider).go('/platform', 'demo');
    await settle(t);
    expect(here(), '/home');
    c.read(openLaterProvider).go('/comments?show=pending', 'demo');
    await settle(t);
    expect(here(), '/comments?show=pending');
    await close(t);
  });

  testWidgets('the admin panel: automatic mode asks first, and a problem opens the right customer', (t) async {
    final server = FakeServer(), c = await open(t, server);
    Future<void> tap(Finder f) async {
      if (f.evaluate().isEmpty) await t.scrollUntilVisible(f, 200, scrollable: find.byType(Scrollable).hitTestable().first);
      await t.ensureVisible(f.first);
      await settle(t);
      await t.tap(f.first);
      await settle(t);
    }
    c.read(routerProvider).go('/platform');
    await settle(t);
    await tap(find.widgetWithText(Item, 'حسابات كل العملاء'));
    await tap(find.descendant(of: find.byType(Pick), matching: find.byType(InkWell)));
    await t.tap(find.widgetWithText(ListTile, pick(modeL['automatic'])).last);
    await settle(t);
    expect(server.writes.where((w) => !w.$2.startsWith('/v1/')), isEmpty);
    await t.tap(find.descendant(of: find.byType(AlertDialog), matching: find.byType(FilledButton)));
    await settle(t);
    expectSent(server, 'PATCH', '/api/t/demo/accounts/facebook_1', {'mode': 'automatic'});
    c.read(routerProvider).routerDelegate.navigatorKey.currentState!.pop();
    await settle(t);
    await tap(find.widgetWithText(Item, 'المشاكل'));
    await press(t, 'فحص التعليقات الآن');
    expectSent(server, 'POST', '/api/admin/run', {});
    await tap(find.descendant(of: find.byType(Item), matching: find.text(long)));
    expect(c.read(appProvider).tenant!['id'], 'other');
    expect(c.read(routerProvider).routerDelegate.currentConfiguration.uri.toString(), '/comments?show=failed');
    expect(find.text('المشاكل'), findsNothing);
    await close(t);
  });

  testWidgets('a protected server is explained and the sign-in is kept', (t) async {
    final server = FakeServer()..fail['/api/me'] = (302, '');
    final c = await open(t, server);
    expect(find.textContaining('الخادم التجريبي محمي'), findsOneWidget);
    server.fail.clear();
    await press(t, 'حاول مرة أخرى');
    expect(c.read(appProvider).phase, Phase.ready);
    await close(t);
  });

  test('a token refused twice ends the session', () async {
    final server = FakeServer()..fail['/overview'] = (401, 'signed_out');
    final vault = MemoryVault('R'), api = Api(server.client, vault);
    var out = 0;
    api.onSignedOut = () => out++;
    await api.auth.restore();
    await expectLater(api.get('/api/t/demo/overview'), throwsA(isA<ApiError>().having((e) => e.status, 'status', 401)));
    expect((out, vault.value), (1, null));
    expect(server.calls.where((c) => c.$2.endsWith('/overview')).length, 2);
  });

  test('labels are made from the website, and nothing here can show a web page', () {
    expect(intentL.length, 11);
    final deps = File('pubspec.yaml').readAsStringSync(), code = [for (final f in Directory('lib').listSync(recursive: true)) if (f is File) f.readAsStringSync()].join();
    expect(deps.contains('webview') || deps.contains('inappwebview'), isFalse);
    for (final x in ['LaunchMode.externalApplication', 'LaunchMode.inAppBrowserView', 'LaunchMode.inAppWebView', 'LaunchMode.platformDefault', 'useWebview: true']) { expect(code.contains(x), isFalse, reason: x); }
  });
}
