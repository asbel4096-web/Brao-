import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/app.dart';
import 'screens/account_settings.dart';
import 'screens/accounts.dart';
import 'screens/ai.dart';
import 'screens/analytics.dart';
import 'screens/comment.dart';
import 'screens/comments.dart';
import 'screens/home.dart';
import 'screens/legal.dart';
import 'screens/login.dart';
import 'screens/more.dart';
import 'screens/plans.dart';
import 'screens/platform.dart';
import 'screens/post.dart';
import 'screens/post_tools.dart';
import 'screens/posts.dart';
import 'screens/rules.dart';
import 'screens/security.dart';
import 'screens/settings.dart';
import 'screens/shell.dart';
import 'screens/team.dart';
import 'screens/usage.dart';

/// A touched notification may arrive before the app knows who is signed in. It waits here.
class OpenLater {
  OpenLater(this._ref);
  final Ref _ref;
  (String, String)? _waiting;
  static const _allowed = ['/comments?show=pending', '/comments?show=failed', '/accounts'];

  void go(String route, String tenant) {
    if (!_allowed.contains(route)) return;
    _waiting = (route, tenant);
    if (_ref.read(appProvider).phase == Phase.ready) take();
  }

  void take() {
    final w = _waiting;
    if (w == null) return;
    _waiting = null;
    final s = _ref.read(appProvider);
    if (s.tenants.any((x) => x['id'] == w.$2) && s.tenant?['id'] != w.$2) _ref.read(appProvider.notifier).choose(w.$2);
    _ref.read(routerProvider).go(w.$1);
  }
}

final openLaterProvider = Provider<OpenLater>(OpenLater.new);

final routerProvider = Provider<GoRouter>((ref) {
  final root = GlobalKey<NavigatorState>(), changed = ValueNotifier(0);
  ref.onDispose(changed.dispose);
  ref.listen(appProvider, (a, b) {
    if (a?.phase == b.phase && a?.tenant?['id'] == b.tenant?['id']) return;
    changed.value++;
    if (b.phase == Phase.ready) WidgetsBinding.instance.addPostFrameCallback((_) => ref.read(openLaterProvider).take());
  });
  GoRoute page(String path, Widget Function(GoRouterState) build) => GoRoute(path: path, parentNavigatorKey: root, builder: (_, s) => build(s));
  StatefulShellBranch tab(String path, Widget Function(GoRouterState) build) => StatefulShellBranch(routes: [GoRoute(path: path, builder: (_, s) => build(s))]);

  final router = GoRouter(
    navigatorKey: root, initialLocation: '/start', refreshListenable: changed,
    redirect: (_, s) {
      final a = ref.read(appProvider), at = s.matchedLocation, legal = at.startsWith('/legal');
      switch (a.phase) {
        case Phase.starting || Phase.failed:
          return at == '/start' ? null : '/start';
        case Phase.signedOut:
          return at == '/login' || legal ? null : '/login';
        case Phase.ready:
          if (a.tenant == null) return at == '/none' || legal || (at == '/platform' && a.superAdmin) ? null : '/none';
          return const ['/start', '/login', '/none', '/'].contains(at) ? '/home' : null;
      }
    },
    errorBuilder: (_, _) => const StartScreen(),
    routes: [
      page('/start', (_) => const StartScreen()),
      page('/login', (_) => const LoginScreen()),
      page('/none', (_) => const NoBusinessScreen()),
      StatefulShellRoute.indexedStack(builder: (_, _, shell) => Shell(shell), branches: [
        tab('/home', (_) => const HomeScreen()),
        tab('/comments', (s) => CommentsScreen(show: s.uri.queryParameters['show'] ?? 'all')),
        tab('/posts', (_) => const PostsScreen()),
        tab('/accounts', (_) => const AccountsScreen()),
        tab('/more', (_) => const MoreScreen()),
      ]),
      page('/comment/:id', (s) => CommentScreen(s.pathParameters['id']!, s.uri.queryParameters['name'] ?? '')),
      page('/post/:id', (s) => PostScreen(s.pathParameters['id']!)),
      page('/account/:id', (s) => AccountSettingsScreen(s.pathParameters['id']!)),
      page('/log', (_) => const ReplyLogScreen()),
      page('/templates', (_) => const TemplatesScreen()),
      page('/rules', (_) => const RulesScreen()),
      page('/ai', (_) => const AiScreen()),
      page('/analytics', (_) => const AnalyticsScreen()),
      page('/usage', (_) => const UsageScreen()),
      page('/plans', (_) => const PlansScreen()),
      page('/team', (_) => const TeamScreen()),
      page('/security', (_) => const SecurityScreen()),
      page('/settings', (_) => const SettingsScreen()),
      page('/platform', (_) => const PlatformScreen()),
      page('/legal/:page', (s) => LegalScreen(s.pathParameters['page']!)),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
