import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'auth.dart';
import 'i18n.dart' as i18n;
import 'json.dart';
import 'push.dart';

final httpProvider = Provider<http.Client>((ref) {
  final c = http.Client();
  ref.onDispose(c.close);
  return c;
});
final vaultProvider = Provider<Vault>((ref) => PhoneVault());
final apiProvider = Provider<Api>((ref) => Api(ref.watch(httpProvider), ref.watch(vaultProvider)));
final pushProvider = Provider<Push>((ref) => Push(ref.watch(apiProvider)));

/// One answer of the server, by address. Refreshed with [reload].
final jsonProvider = FutureProvider.autoDispose.family<J, String>((ref, path) => ref.watch(apiProvider).get(path));
final pictureProvider = FutureProvider.autoDispose.family<Uint8List?, String>((ref, path) {
  // Kept for a short while, so that scrolling back does not download it again.
  final link = ref.keepAlive(), t = Timer(const Duration(minutes: 2), link.close);
  ref.onDispose(t.cancel);
  return ref.watch(apiProvider).picture(path);
});

/// After a change, everything on the screen is read again.
void reload(WidgetRef ref) => ref.invalidate(jsonProvider);

enum Phase { starting, signedOut, failed, ready }

const _roles = ['viewer', 'moderator', 'tenant_admin', 'tenant_owner', 'super_admin'];
bool roleAtLeast(String role, String min) => _roles.indexOf(role) >= _roles.indexOf(min);

@immutable
class AppState {
  const AppState({this.phase = Phase.starting, this.me = const {}, this.tenantId = '', this.error, this.lang = 'ar', this.mode = ThemeMode.system});
  final Phase phase;
  final J me;
  final String tenantId;
  final Object? error;
  final String lang;
  final ThemeMode mode;

  List<J> get tenants => me.list('tenants');
  J get user => me.m('user');
  J get platform => me.m('platform');
  bool get superAdmin => user.b('superAdmin');
  J? get tenant => tenants.where((x) => x.s('id') == tenantId).firstOrNull ?? tenants.firstOrNull;
  String get role => tenant?.s('role') ?? '';
  bool can(String min) => tenant != null && roleAtLeast(role, min);
  String get base => '/api/t/${tenant?.s('id')}';

  AppState copy({Phase? phase, J? me, String? tenantId, Object? error, String? lang, ThemeMode? mode}) =>
      AppState(phase: phase ?? this.phase, me: me ?? this.me, tenantId: tenantId ?? this.tenantId, error: error, lang: lang ?? this.lang, mode: mode ?? this.mode);
}

final appProvider = NotifierProvider<App, AppState>(App.new);

class App extends Notifier<AppState> {
  late SharedPreferences _prefs;
  Api get _api => ref.read(apiProvider);

  @override
  AppState build() => const AppState();

  Future<void> start() async {
    _prefs = await SharedPreferences.getInstance();
    final lang = _prefs.getString('lang') ?? 'ar';
    i18n.lang = lang;
    state = AppState(lang: lang, mode: ThemeMode.values.asNameMap()[_prefs.getString('mode')] ?? ThemeMode.system, tenantId: _prefs.getString('tenant') ?? '');
    _api.onSignedOut = _signedOut;
    var signedIn = false;
    try {
      // The iPhone keeps the Keychain after an app is deleted. A fresh install starts signed out.
      if (_prefs.getBool('installed') != true) {
        await _api.auth.signOut();
        await _prefs.setBool('installed', true);
      }
      signedIn = await _api.auth.restore();
    } catch (_) {/* an unreadable store means signing in again */}
    signedIn ? await enter() : _signedOut();
  }

  void _signedOut() {
    if (state.phase == Phase.signedOut) return;
    state = AppState(phase: Phase.signedOut, lang: state.lang, mode: state.mode, tenantId: state.tenantId);
    ref.invalidate(jsonProvider);
    ref.invalidate(pictureProvider);
  }

  /// Reads who is signed in. Called at the start and after signing in.
  Future<void> enter({bool first = false}) async {
    try {
      if (first) await _api.post('/api/app/session');
      final me = await _api.get('/api/me');
      state = state.copy(phase: Phase.ready, me: me);
      _push();
    } on ApiError catch (e) {
      if (e.status == 401) return _signedOut();
      if (first) rethrow;
      state = state.copy(phase: Phase.failed, error: e);
    }
  }

  void retry() {
    state = state.copy(phase: Phase.starting);
    unawaited(enter());
  }

  void _push() {
    final id = state.tenant?.s('id');
    if (id != null) unawaited(ref.read(pushProvider).register(id, state.lang));
  }

  Future<void> choose(String id) async {
    state = state.copy(tenantId: id);
    await _prefs.setString('tenant', id);
    _push();
  }

  Future<void> setLang(String lang) async {
    i18n.lang = lang;
    state = state.copy(lang: lang);
    await _prefs.setString('lang', lang);
    if (state.phase == Phase.ready) _push();
  }

  Future<void> setMode(ThemeMode mode) async {
    state = state.copy(mode: mode);
    await _prefs.setString('mode', mode.name);
  }

  Future<void> signOut({bool everywhere = false}) async {
    if (everywhere) await _api.delete('/api/auth/session?everywhere=1');
    if (!everywhere) await ref.read(pushProvider).forget();
    await _api.auth.signOut();
    _signedOut();
  }

  Future<bool> deleteAccount() async {
    final r = await _api.delete('/api/app/account', {'confirm': 'DELETE'});
    await _api.auth.signOut();
    _signedOut();
    return r.b('signInDeleted');
  }
}
