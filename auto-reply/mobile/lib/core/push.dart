// The server sends to registration tokens, so the token API stays until it moves to installation IDs.
// ignore_for_file: deprecated_member_use
import 'dart:async';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

import 'api.dart';
import 'json.dart';

/// Notifications. Off, without any error, until the server has the values of the registered phone apps.
class Push {
  Push(this._api);
  final Api _api;
  bool? _ready;
  String? _token;
  String _tenant = '', _lang = 'ar';

  /// Opens the screen a notification is about.
  void Function(String route, String tenant)? onOpen;
  void Function(String title, String body, String route, String tenant)? onMessage;

  Future<bool> _start() async {
    if (_ready != null) return _ready!;
    if (!Platform.isAndroid && !Platform.isIOS) return _ready = false;
    final o = (await _api.config()).m('push').m(Platform.isIOS ? 'ios' : 'android');
    if (o.isEmpty) return _ready = false;
    await Firebase.initializeApp(options: FirebaseOptions(apiKey: o.s('apiKey'), appId: o.s('appId'), messagingSenderId: o.s('senderId'), projectId: o.s('projectId'), iosBundleId: 'com.bratsho.autoreply'));
    final m = FirebaseMessaging.instance;
    m.onTokenRefresh.listen((t) {
      _token = t;
      unawaited(_save().catchError((_) {}));
    });
    FirebaseMessaging.onMessageOpenedApp.listen(_open);
    FirebaseMessaging.onMessage.listen((x) => onMessage?.call(x.notification?.title ?? '', x.notification?.body ?? '', '${x.data['route'] ?? ''}', '${x.data['tenant'] ?? ''}'));
    final first = await m.getInitialMessage();
    if (first != null) _open(first);
    return _ready = true;
  }

  void _open(RemoteMessage x) => onOpen?.call('${x.data['route'] ?? ''}', '${x.data['tenant'] ?? ''}');

  Future<void> register(String tenant, String lang) async {
    _tenant = tenant;
    _lang = lang;
    try {
      if (!await _start()) return;
      final m = FirebaseMessaging.instance, s = await m.requestPermission();
      if (s.authorizationStatus == AuthorizationStatus.denied) return;
      // Apple gives its own token first, sometimes a few seconds later.
      for (var i = 0; Platform.isIOS && i < 5 && await m.getAPNSToken() == null; i++) {
        await Future<void>.delayed(const Duration(seconds: 2));
      }
      _token = await m.getToken();
      await _save();
    } catch (_) {/* the app works the same without notifications */}
  }

  Future<void> _save() async {
    if (_token == null || _tenant.isEmpty) return;
    await _api.put('/api/app/devices', {'token': _token, 'tenant': _tenant, 'platform': Platform.isIOS ? 'ios' : 'android', 'lang': _lang});
  }

  /// Before signing out, so that this phone hears nothing more.
  Future<void> forget() async {
    if (_token == null) return;
    try {
      await _api.delete('/api/app/devices', {'token': _token});
      await FirebaseMessaging.instance.deleteToken();
    } catch (_) {}
    _token = null;
  }
}
