import 'dart:async';
import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import 'json.dart';

class AuthError implements Exception {
  AuthError(this.code);
  final String code;
}

/// Where the sign-in is kept: the Keychain on iPhone, the Keystore on Android.
abstract class Vault {
  Future<String?> read();
  Future<void> write(String? value);
}

class PhoneVault implements Vault {
  static const _store = FlutterSecureStorage(iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device));
  static const _key = 'refresh';
  @override
  Future<String?> read() => _store.read(key: _key);
  @override
  Future<void> write(String? value) => value == null ? _store.delete(key: _key) : _store.write(key: _key, value: value);
}

/// Firebase sign-in through Google's own public addresses. The password goes to Google only and is never kept.
class Auth {
  Auth(this._http, this._vault, this._apiKey);
  final http.Client _http;
  final Vault _vault;
  final Future<String> Function() _apiKey;

  String? _refresh, _token;
  DateTime _until = DateTime(0);
  Future<String?>? _renewing;

  /// The last known token, for pictures.
  String? get current => _token;

  Future<bool> restore() async => (_refresh = await _vault.read()) != null;

  Future<void> signIn(String email, String password) async {
    final r = await _call('accounts:signInWithPassword', {'email': email, 'password': password, 'returnSecureToken': true});
    if (r.s('refreshToken').isEmpty) throw AuthError('MFA');
    await _keep(r.s('idToken'), r.s('refreshToken'), r.s('expiresIn'));
  }

  /// Creates the account and sends the confirmation message. The person signs in after confirming.
  Future<void> signUp(String email, String password) async {
    final r = await _call('accounts:signUp', {'email': email, 'password': password, 'returnSecureToken': true});
    await _call('accounts:sendOobCode', {'requestType': 'VERIFY_EMAIL', 'idToken': r.s('idToken')});
  }

  Future<void> resetPassword(String email) async {
    try {
      await _call('accounts:sendOobCode', {'requestType': 'PASSWORD_RESET', 'email': email});
    } on AuthError catch (e) {
      // The same answer whether or not the address has an account.
      if (e.code != 'EMAIL_NOT_FOUND') rethrow;
    }
  }

  Future<void> signOut() async {
    _refresh = _token = null;
    _until = DateTime(0);
    await _vault.write(null);
  }

  /// A token good for the next minutes, or null when the person has to sign in again.
  Future<String?> token({bool fresh = false}) {
    if (_refresh == null) return Future.value();
    if (!fresh && DateTime.now().isBefore(_until)) return Future.value(_token);
    return _renewing ??= _renew().whenComplete(() => _renewing = null);
  }

  Future<String?> _renew() async {
    final http.Response r;
    try {
      r = await _http.post(Uri.parse('$tokenBase/v1/token?key=${await _apiKey()}'), body: {'grant_type': 'refresh_token', 'refresh_token': _refresh}).timeout(const Duration(seconds: 20));
    } catch (_) {
      throw AuthError('OFFLINE');
    }
    if (r.statusCode == 200) {
      final d = _decode(r);
      await _keep(d.s('id_token'), d.s('refresh_token'), d.s('expires_in'));
      return _token;
    }
    // Only a refusal ends the session. A busy server does not.
    if (r.statusCode != 400 && r.statusCode != 403) throw AuthError('BUSY');
    await signOut();
    return null;
  }

  Future<void> _keep(String token, String refresh, String seconds) async {
    _token = token;
    _until = DateTime.now().add(Duration(seconds: (int.tryParse(seconds) ?? 3600) - 120));
    if (_refresh != refresh) await _vault.write(refresh);
    _refresh = refresh;
  }

  Future<J> _call(String what, J body) async {
    final http.Response r;
    try {
      r = await _http.post(Uri.parse('$authBase/v1/$what?key=${await _apiKey()}'), headers: {'content-type': 'application/json'}, body: jsonEncode(body)).timeout(const Duration(seconds: 20));
    } catch (_) {
      throw AuthError('OFFLINE');
    }
    final d = _decode(r);
    if (r.statusCode == 200) return d;
    throw AuthError(d.m('error').s('message').split(' ').first);
  }

  static J _decode(http.Response r) {
    try {
      return (jsonDecode(utf8.decode(r.bodyBytes)) as Map).cast<String, dynamic>();
    } catch (_) {
      return {};
    }
  }
}
