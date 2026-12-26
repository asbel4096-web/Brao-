import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import '../config.dart';
import 'auth.dart';
import 'json.dart';

class ApiError implements Exception {
  ApiError(this.code, [this.status = 0, this.fields = const []]);
  final String code;
  final int status;
  final List<String> fields;
  bool has(String field) => fields.any((f) => f.startsWith(field));
}

/// The same addresses the dashboard uses.
class Api {
  Api(this._http, Vault vault) {
    auth = Auth(_http, vault, () async => (await config()).s('authKey'));
  }
  final http.Client _http;
  late final Auth auth;
  void Function()? onSignedOut;
  J? _config;

  /// Public values, asked for once.
  Future<J> config() async => _config ??= await _send('GET', '/api/app/config', null, null);

  Future<J> get(String path) => call('GET', path);
  Future<J> post(String path, [J? body]) => call('POST', path, body ?? {});
  Future<J> patch(String path, J body) => call('PATCH', path, body);
  Future<J> put(String path, J body) => call('PUT', path, body);
  Future<J> delete(String path, [J? body]) => call('DELETE', path, body);

  Future<J> call(String method, String path, [J? body]) async {
    for (var again = false; ; again = true) {
      final String? token;
      try {
        token = await auth.token(fresh: again);
      } on AuthError catch (e) {
        throw ApiError(e.code == 'OFFLINE' ? 'offline' : 'server_error');
      }
      if (token == null) {
        onSignedOut?.call();
        throw ApiError('signed_out', 401);
      }
      try {
        return await _send(method, path, body, token);
      } on ApiError catch (e) {
        if (e.status != 401) rethrow;
        // Once with a new token: the old one may have just ended.
        if (!again) continue;
        await auth.signOut();
        onSignedOut?.call();
        rethrow;
      }
    }
  }

  /// A post's picture. Null when there is none; pictures never raise an error.
  Future<Uint8List?> picture(String path) async {
    try {
      final token = await auth.token();
      if (token == null) return null;
      final r = await _http.get(Uri.parse('$apiBase$path'), headers: {'authorization': 'Bearer $token'}).timeout(const Duration(seconds: 20));
      return r.statusCode == 200 && (r.headers['content-type'] ?? '').startsWith('image/') ? r.bodyBytes : null;
    } catch (_) {
      return null;
    }
  }

  Future<J> _send(String method, String path, J? body, String? token) async {
    final req = http.Request(method, Uri.parse('$apiBase$path'))..followRedirects = false;
    if (token != null) req.headers['authorization'] = 'Bearer $token';
    if (body != null) {
      req.headers['content-type'] = 'application/json';
      req.body = jsonEncode(body);
    }
    final http.Response r;
    try {
      r = await http.Response.fromStream(await _http.send(req).timeout(const Duration(seconds: 70)));
    } catch (_) {
      throw ApiError('offline');
    }
    // A redirect means something in front of the server, such as Vercel's own sign-in, stopped the app.
    if (r.statusCode >= 300 && r.statusCode < 400) throw ApiError('closed_server', r.statusCode);
    J? data;
    try {
      data = (jsonDecode(utf8.decode(r.bodyBytes)) as Map).cast<String, dynamic>();
    } catch (_) {}
    if (r.statusCode < 300 && data != null) return data;
    throw ApiError(data?['error'] is String ? data!['error'] as String : 'server_error', r.statusCode, data?.strings('fields') ?? const []);
  }
}
