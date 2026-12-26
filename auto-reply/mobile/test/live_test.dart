import 'dart:io';
import 'dart:ui' as ui;

import 'package:bratsho_auto_reply/config.dart';
import 'package:bratsho_auto_reply/core/app.dart';
import 'package:bratsho_auto_reply/core/i18n.dart' hide lang;
import 'package:bratsho_auto_reply/core/labels.dart';
import 'package:bratsho_auto_reply/main.dart';
import 'package:bratsho_auto_reply/router.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/io_client.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fake.dart';

/// The app against `npm run dev:local`, with made-up data. Runs only when asked for:
/// flutter test test/live_test.dart --dart-define=LIVE=C:/some/folder --dart-define=API_BASE=http://localhost:3100
///   --dart-define=AUTH_BASE=http://127.0.0.1:9199/identitytoolkit.googleapis.com --dart-define=TOKEN_BASE=http://127.0.0.1:9199/securetoken.googleapis.com
String tr(String ar, String en) => lang == 'ar' ? ar : en;
const folder = String.fromEnvironment('LIVE'), lang = String.fromEnvironment('APP_LANG', defaultValue: 'ar'), dark = bool.fromEnvironment('DARK');

Future<void> wait(WidgetTester t, [int turns = 8]) async {
  for (var i = 0; i < turns; i++) {
    await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 60)));
    await t.pump(const Duration(milliseconds: 120));
  }
}

void main() {
  testWidgets('every screen works with the real server', skip: folder.isEmpty || !apiBase.startsWith('http://localhost'), timeout: const Timeout(Duration(minutes: 5)), (t) async {
    t.view.physicalSize = const Size(780, 1688);
    t.view.devicePixelRatio = 2;
    addTearDown(t.view.reset);
    SharedPreferences.setMockInitialValues({'installed': true, 'lang': lang, 'mode': dark ? 'dark' : 'light'});
    final client = await t.runAsync(() async => HttpOverrides.runZoned(() => IOClient(HttpClient()), createHttpClient: (c) => _Real().createHttpClient(c)));
    final shot = GlobalKey();
    await t.pumpWidget(ProviderScope(retry: (_, _) => null, overrides: [httpProvider.overrideWithValue(client!), vaultProvider.overrideWithValue(MemoryVault())], child: RepaintBoundary(key: shot, child: const AutoReplyApp())));
    await wait(t);
    var no = 0;
    Future<void> photo(String name) async {
      await t.pump();
      final image = (shot.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImageSync(pixelRatio: 1);
      await t.runAsync(() async => File('$folder/${'${no++}'.padLeft(2, '0')}_$name.png').writeAsBytes((await image.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List()));
    }

    await photo('login');
    await t.enterText(find.byType(TextField).at(0), 'owner@example.com');
    await t.enterText(find.byType(TextField).at(1), 'local-only-password');
    await t.testTextInput.receiveAction(TextInputAction.done);
    final c = ProviderScope.containerOf(t.element(find.byType(AutoReplyApp)), listen: false);
    for (var i = 0; i < 60 && c.read(appProvider).phase != Phase.ready; i++) { await wait(t, 4); }
    expect(c.read(appProvider).phase, Phase.ready);
    for (final p in ['/home', '/comments?show=pending', '/comments?show=all', '/posts', '/accounts', '/more', '/post/facebook_1001__p1', '/account/facebook_1001', '/comment/facebook_demo000?name=x', '/log', '/templates', '/rules', '/ai', '/analytics', '/usage', '/plans', '/team', '/security', '/settings', '/legal/privacy']) {
      c.read(routerProvider).go(p);
      await wait(t);
      final loading = find.byWidgetPredicate((w) => w is Semantics && w.properties.label == tr('جار التحميل', 'Loading'), skipOffstage: false);
      for (var i = 0; i < 90 && loading.evaluate().isNotEmpty; i++) { await wait(t, 3); }
      expect(loading, findsNothing, reason: '$p is still loading');
      expect(t.takeException(), isNull, reason: p);
      for (final e in ['server_error', 'not_found', 'forbidden', 'offline']) { expect(find.text(pick(errorL[e])), findsNothing, reason: '$p: $e'); }
      await photo(p.replaceAll(RegExp('[^a-z]'), '_'));
    }
    await t.runAsync(() => c.read(appProvider.notifier).signOut());
    await wait(t);
    expect(c.read(appProvider).phase, Phase.signedOut);
    await close(t);
  });
}

class _Real extends HttpOverrides {}
