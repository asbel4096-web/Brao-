import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_web_auth_2/flutter_web_auth_2.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../ui/widgets.dart';
import 'api.dart';
import 'i18n.dart';
import 'json.dart';

const _channel = MethodChannel('com.bratsho.autoreply/open');

/// Opens a post inside the Facebook or Instagram app. A browser is never opened: without the app, the link is copied.
Future<void> openPost(String link) async {
  final u = Uri.tryParse(link);
  if (u == null || u.scheme != 'https' || !RegExp(r'(^|\.)(facebook\.com|instagram\.com|fb\.watch)$').hasMatch(u.host)) return;
  var opened = false;
  try {
    opened = Platform.isAndroid ? await _channel.invokeMethod<bool>('post', link) ?? false : await launchUrl(u, mode: LaunchMode.externalNonBrowserApplication);
  } catch (_) {}
  if (opened) return;
  await Clipboard.setData(ClipboardData(text: link));
  toast(t('التطبيق غير مثبت على هاتفك، فنسخنا رابط المنشور.', 'The app is not on your phone, so the post link was copied.'));
}

/// Meta's own sign-in window. Meta allows no other way, and refuses windows drawn inside an app.
/// Returns the same result names as the website.
Future<String> connectAccount(Api api, String tenant, String provider) async {
  final start = await api.post('/api/app/connect', {'tenant': tenant, 'provider': provider});
  final String back;
  try {
    back = await FlutterWebAuth2.authenticate(url: start.s('url'), callbackUrlScheme: callbackScheme, options: const FlutterWebAuth2Options(useWebview: false));
  } on PlatformException catch (e) {
    return e.code == 'CANCELED' ? 'cancelled' : 'failed';
  }
  final q = Uri.parse(back).queryParameters;
  if ((q['code'] ?? '').isEmpty) return 'cancelled';
  return (await api.post('/api/app/connect/finish', {'state': q['state'] ?? '', 'code': q['code'], 'nonce': start.s('nonce')})).s('result');
}
