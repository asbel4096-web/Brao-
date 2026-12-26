import 'package:bratsho_auto_reply/hosts.dart';
import 'package:bratsho_auto_reply/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('only the web app and the sign-in pages stay inside', () {
    for (final u in ['https://$webHost/dashboard/posts', 'https://www.facebook.com/v1/dialog/oauth', 'https://instagram.com/x', 'https://vercel.com/login']) {
      expect(staysInside(Uri.parse(u)), isTrue, reason: u);
    }
    for (final u in [
      'http://$webHost/',
      'https://evilfacebook.com/',
      'https://facebook.com.evil.com/',
      'https://$webHost.evil.com/',
      'https://bratshocar.com/',
      'javascript:alert(1)',
      'intent://x',
    ]) {
      expect(staysInside(Uri.parse(u)), isFalse, reason: u);
    }
  });
  test('only ordinary links are handed to the phone', () {
    expect(['https://a.com', 'tel:+218911', 'mailto:a@b.c'].every((u) => opensOutside(Uri.parse(u))), isTrue);
    expect(['intent://x', 'file:///etc', 'javascript:1'].any((u) => opensOutside(Uri.parse(u))), isFalse);
  });
  testWidgets('the offline screen speaks Arabic and retries', (t) async {
    t.platformDispatcher.localeTestValue = const Locale('ar');
    addTearDown(t.platformDispatcher.clearLocaleTestValue);
    var n = 0;
    await t.pumpWidget(MaterialApp(home: OfflineView(onRetry: () => n++)));
    expect(find.text('تعذر الاتصال'), findsOneWidget);
    await t.tap(find.text('حاول مرة أخرى'));
    expect(n, 1);
  });
}
