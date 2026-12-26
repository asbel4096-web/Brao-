import 'dart:convert';

import 'package:bratsho_auto_reply/core/app.dart';
import 'package:bratsho_auto_reply/core/auth.dart';
import 'package:bratsho_auto_reply/core/json.dart';
import 'package:bratsho_auto_reply/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

class MemoryVault implements Vault {
  MemoryVault([this.value]);
  String? value;
  @override
  Future<String?> read() async => value;
  @override
  Future<void> write(String? v) async => value = v;
}

const at = '2026-12-20T10:00:00.000Z', long = 'معرض براتشو كار الرئيسي للسيارات المستعملة والجديدة في طرابلس الكبرى';
J plan(String id, {bool ai = true}) => {'id': id, 'name': {'ar': 'المؤسسات', 'en': id}, 'maxAccounts': 20, 'maxCommentsPerMonth': 100000, 'maxMembers': 50, 'aiEnabled': ai, 'aiMonthlyLimitUsd': 50, 'advancedAnalytics': true, 'order': 1, 'usable': true};
J comment(String id, String status, {String? reply, String error = ''}) => {
  'id': id, 'platform': 'facebook', 'accountId': 'facebook_1', 'accountName': long, 'commentText': 'السلام عليكم، شن آخر سعر للسيارة هذه؟ $id', 'intent': 'price_inquiry', 'confidence': 0.92, 'decisionSource': 'keywords', 'approvalStatus': status == 'published' ? 'auto_approved' : 'pending',
  'processingStatus': status, 'suggestedReply': reply ?? 'أهلاً {customer_name}، السعر 33,000 د.ل.', 'publishedReply': status == 'published' ? 'أهلاً بك' : null, 'reasons': ['manual_mode', 'category_review'], 'errorClass': error.isEmpty ? null : error, 'receivedAt': at, 'updatedAt': at, 'repliedAt': status == 'published' ? at : null,
};
J post(String id, {bool? enabled}) => {'id': id, 'accountId': 'facebook_1', 'accountName': long, 'platform': 'facebook', 'text': id == 'p2' ? '' : 'هيونداي سوناتا 2016 للبيع، حالة ممتازة، ماشية قليل $id', 'permalink': 'https://www.facebook.com/1', 'hasImage': false, 'kind': 'photo', 'publishedAt': at, 'commentsCount': 1200, 'enabled': enabled, 'requireApproval': false, 'hasTemplate': true, 'templateLevel': 'post'};

/// Answers like the real server and remembers what it was asked.
class FakeServer {
  FakeServer({this.role = 'tenant_owner', this.superAdmin = true});
  String role;
  bool superAdmin, stopped = false, tenants = true;
  final calls = <(String, String, J)>[];
  final fail = <String, (int, String)>{};
  late final client = MockClient(_answer);

  Iterable<(String, String, J)> get writes => calls.where((c) => c.$1 != 'GET' && !c.$2.endsWith('/posts/sync'));

  Future<http.Response> _answer(http.Request r) async {
    final path = r.url.path, body = r.method == 'GET' || r.body.isEmpty || !(r.headers['content-type'] ?? '').contains('json') ? <String, dynamic>{} : (jsonDecode(r.body) as Map).cast<String, dynamic>();
    http.Response ok(Object o, [int status = 200]) => http.Response.bytes(utf8.encode(jsonEncode(o)), status, headers: {'content-type': 'application/json'});
    calls.add((r.method, r.url.query.isEmpty || path.startsWith('/v1/') ? path : '$path?${r.url.query}', body));
    if (path.startsWith('/v1/token')) return ok({'id_token': 'T2', 'refresh_token': 'R', 'expires_in': '3600'});
    if (path.contains('signInWithPassword')) return body['password'] == 'right-password' ? ok({'idToken': 'T1', 'refreshToken': 'R', 'expiresIn': '3600'}) : ok({'error': {'message': 'INVALID_LOGIN_CREDENTIALS'}}, 400);
    if (path == '/api/app/config') return ok({'authKey': 'K', 'push': {'android': null, 'ios': null}});
    if (!(r.headers['authorization'] ?? '').startsWith('Bearer T')) return ok({'error': 'signed_out'}, 401);
    for (final f in fail.entries) { if (path.endsWith(f.key)) return f.value.$1 >= 300 && f.value.$1 < 400 ? http.Response('', f.value.$1, headers: {'location': 'https://vercel.com'}) : ok({'error': f.value.$2}, f.value.$1); }
    if (r.method != 'GET') return ok(path.endsWith('/preview') ? {'decision': {'action': 'publish', 'intent': 'price_inquiry', 'source': 'keywords', 'reply': 'السعر 33,000', 'reasons': <String>[]}} : path.endsWith('/sync') ? {'results': <Object>[]} : {'ok': true, 'subscribed': true, 'signInDeleted': true});
    final key = path.replaceFirst('/api/t/demo', '');
    final account = {'id': 'facebook_1', 'name': long, 'platform': 'facebook', 'username': null, 'status': 'active', 'automationEnabled': true, 'mode': 'hybrid', 'minConfidence': 0.75, 'nestedComments': 'review', 'webhookSubscribed': true, 'updatedAt': at, 'syncedAt': DateTime.now().toIso8601String(), 'replyTemplate': '', 'categoryPolicy': {for (final i in ['price_inquiry', 'complaint', 'unknown', 'spam']) i: 'review'}};
    final usage = {'comments': 1234, 'processed': 1200, 'autoReplies': 900, 'approvedReplies': 100, 'aiCalls': 120, 'aiMicros': 15500, 'platform': {'facebook': 1234}, 'account': {'facebook_1': 1234}, 'intents': {'price_inquiry': 800, 'unknown': 90}};
    final days = [for (var i = 1; i <= 14; i++) {'key': '2026-12-${'$i'.padLeft(2, '0')}', ...usage, 'autoReplies': i * 3, 'approvedReplies': i}];
    return switch (key) {
      '/api/me' => ok({'user': {'uid': 'u', 'email': 'owner@example.com', 'emailVerified': true, 'superAdmin': superAdmin}, 'tenants': tenants ? [{'id': 'demo', 'name': long, 'role': role}, {'id': 'other', 'name': 'معرض آخر', 'role': 'viewer'}] : <Object>[], 'platform': {'facebook': true, 'instagram': false, 'ai': true, 'publishing': true, 'stopped': false}}),
      '/overview' => ok({'month': usage, 'days': days, 'pending': 3, 'failed': 1, 'accounts': [account, {...account, 'id': 'instagram_2', 'platform': 'instagram', 'status': 'needs_reconnect'}], 'emergencyStop': stopped, 'platformStopped': false, 'publishing': true, 'plan': plan('Enterprise')}),
      '/comments' => ok({'comments': [if (r.url.queryParameters['before'] == null) ...[comment('c1', 'awaiting_review'), comment('c2', 'published'), comment('c3', 'failed', error: 'unknown')] else comment('c4', 'published')], 'next': r.url.queryParameters['before'] == null ? at : null}),
      '/comments/c3' => ok({'comment': comment('c3', 'failed', error: 'unknown'), 'post': post('p1'), 'listing': null, 'canLinkListing': true, 'history': [{'action': 'reply_failed', 'at': at}]}),
      '/accounts' => ok({'accounts': [account, {...account, 'id': 'instagram_2', 'platform': 'instagram', 'username': 'bratsho.demo', 'webhookSubscribed': false}, {...account, 'id': 'facebook_3', 'status': 'pending_selection'}], 'providers': {'facebook': true, 'instagram': false}}),
      '/posts' => ok({'accounts': [account], 'generalReply': 'أهلاً', 'posts': [post('p1', enabled: true), post('p2', enabled: false), post('p3')]}),
      '/posts/p1' => ok({'post': post('p1'), 'account': account, 'settings': {'template': 'أهلاً {customer_name}', 'enabled': true, 'requireApproval': false, 'useKeywords': true, 'useAi': true, 'intents': ['price_inquiry'], 'maxReplies': 50, 'vehicleName': '', 'price': null, 'listingUrl': ''}, 'own': true, 'replyCount': 4, 'published': 7, 'inherited': {'level': 'general', 'text': ''}, 'listing': null}),
      '/posts/log' => ok({'rows': [{...comment('c2', 'published'), 'post': 'p1', 'postText': 'هيونداي', 'postKnown': true, 'reply': 'أهلاً بك', 'published': true}]}),
      '/rules' => ok({'rules': [{'id': 'r1', 'name': 'الضمان', 'enabled': true, 'priority': 80, 'match': 'partial', 'keywords': ['ضمان', 'كفالة'], 'intent': 'vehicle_details', 'action': 'reply', 'reply': 'اتصل بنا على {phone}', 'accountIds': ['facebook_1'], 'postIds': <String>[]}]}),
      '/settings' => ok({'settings': {'ai': {'enabled': true, 'dailyLimitUsd': 0.5, 'monthlyLimitUsd': 5}, 'retentionDays': 90, 'allowedDomains': ['example.com'], 'shareListingPhone': false, 'listingSource': 'bratsho_car', 'emergencyStop': stopped}, 'prompt': {'version': 1, 'businessName': long, 'tone': 'ودود', 'instructions': '', 'templates': <String, Object>{}}, 'planAi': true, 'planAiLimitUsd': 50, 'provider': {'name': 'gateway', 'model': 'openai/gpt-4.1-nano'}}),
      '/members' => ok({'members': [{'id': 'm1', 'email': 'owner@example.com', 'role': 'tenant_owner', 'status': 'active', 'me': true}, {'id': 'm2', 'email': 'a.very.long.address.for.a.member@example.com', 'role': 'moderator', 'status': 'invited', 'me': false}], 'max': 50}),
      '/logs' => ok({'logs': [{'id': 'l', 'action': 'settings_changed', 'at': at, 'by': 'owner@example.com'}]}),
      '/usage' => ok({'plan': plan('Enterprise'), 'subscription': {'status': 'trialing', 'renewsAt': at}, 'usable': true, 'month': usage, 'lastMonth': usage, 'day': usage, 'ai': {'enabled': true, 'dailyLimitUsd': 0.5, 'monthlyLimitUsd': 5}, 'accounts': 3, 'members': 2}),
      '/analytics' => ok({'days': days, 'maxDays': 90, 'accounts': {'facebook_1': long}}),
      '/api/admin/plans' => ok({'plans': [plan('Starter', ai: false), plan('Enterprise')]}),
      '/api/admin/tenants' => ok({'tenants': [{'id': 'demo', 'name': long, 'status': 'active', 'planId': 'Enterprise', 'subscriptionStatus': 'trialing', 'renewsAt': at, 'comments': 1234, 'aiMicros': 15500, 'listingSource': 'none'}]}),
      '/api/admin/overview' => ok({'month': usage, 'days': days, 'tenants': {'total': 2, 'active': 1}, 'failed': 1, 'pending': 3, 'queued': 0, 'ending': [{'id': 'other', 'name': 'معرض آخر', 'renewsAt': at}], 'accounts': [{...account, 'tenantId': 'demo', 'tenantName': long, 'comments': 1234}, {...account, 'id': 'instagram_2', 'platform': 'instagram', 'status': 'needs_reconnect', 'tenantId': 'other', 'tenantName': 'معرض آخر', 'comments': 0}], 'failures': [{'id': 'c9', 'tenantId': 'other', 'tenantName': 'معرض آخر', 'accountName': long, 'platform': 'facebook', 'errorClass': 'permanent', 'at': at}]}),
      '/api/admin/logs' => ok({'logs': [{'id': 'l', 'action': 'platform.run', 'at': at, 'by': 'platform', 'tenantName': null}, {'id': 'l2', 'action': 'rule.created', 'at': at, 'by': 'owner@example.com', 'tenantName': long}]}),
      '/api/admin/webhooks' => ok({'webhooks': [{'object': 'page', 'state': 'ready'}, {'object': 'instagram', 'state': 'missing'}]}),
      _ => ok({'error': 'not_found'}, 404),
    };
  }
}

/// Starts the whole app, as a phone would.
Future<ProviderContainer> open(WidgetTester t, FakeServer server, {bool signedIn = true, String lang = 'ar', bool dark = false, double text = 1, Size size = const Size(360, 700)}) async {
  t.view.physicalSize = size * 2;
  t.view.devicePixelRatio = 2;
  t.platformDispatcher.textScaleFactorTestValue = text;
  addTearDown(t.view.reset);
  addTearDown(t.platformDispatcher.clearAllTestValues);
  SharedPreferences.setMockInitialValues({'installed': true, 'lang': lang, 'mode': dark ? 'dark' : 'light'});
  await t.pumpWidget(ProviderScope(key: UniqueKey(), retry: (_, _) => null, overrides: [httpProvider.overrideWithValue(server.client), vaultProvider.overrideWithValue(MemoryVault(signedIn ? 'R' : null))], child: const AutoReplyApp()));
  await settle(t);
  return ProviderScope.containerOf(t.element(find.byType(AutoReplyApp)), listen: false);
}

/// The app refreshes on its own now and then, so waiting for stillness would never end.
Future<void> settle(WidgetTester t) async {
  for (var i = 0; i < 12; i++) { await t.pump(const Duration(milliseconds: 80)); }
}

/// Leaves no running timers behind.
Future<void> close(WidgetTester t) async {
  await t.pumpWidget(const SizedBox());
  await t.pump(const Duration(minutes: 3));
}
