import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import 'hosts.dart';

const blue = Color(0xFF1F47C4);

void main() => runApp(const AutoReplyApp());

class AutoReplyApp extends StatelessWidget {
  const AutoReplyApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'رد براتشو',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: blue, primary: blue),
      scaffoldBackgroundColor: Colors.white,
    ),
    home: const WebScreen(),
  );
}

class WebScreen extends StatefulWidget {
  const WebScreen({super.key});

  @override
  State<WebScreen> createState() => _WebScreenState();
}

class _WebScreenState extends State<WebScreen> {
  late final WebViewController _web;
  bool _opened = false, _failed = false;
  Uri _wanted = home;

  @override
  void initState() {
    super.initState();
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.white)
      ..setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: _decide,
          onPageFinished: (_) => _set(() => _opened = true),
          onWebResourceError: (e) {
            // A picture that did not load, or a link sent to the browser, is not a failure of the page.
            if (e.isForMainFrame != true || e.errorCode == -999 || e.errorCode == 102) return;
            final url = Uri.tryParse(e.url ?? '');
            _set(() {
              _wanted = url != null && staysInside(url) ? url : home;
              _failed = true;
            });
          },
        ),
      )
      ..loadRequest(home);
    // An iPhone has no back button: swiping from the edge goes back.
    final platform = _web.platform;
    if (platform is WebKitWebViewController) platform.setAllowsBackForwardNavigationGestures(true);
  }

  void _set(VoidCallback change) {
    if (mounted) setState(change);
  }

  NavigationDecision _decide(NavigationRequest r) {
    final url = Uri.tryParse(r.url);
    // Frames inside a page follow that page's own rules.
    if (!r.isMainFrame || r.url == 'about:blank' || (url != null && staysInside(url))) return NavigationDecision.navigate;
    if (url != null && opensOutside(url)) launchUrl(url, mode: LaunchMode.externalApplication).ignore();
    return NavigationDecision.prevent;
  }

  void _retry() {
    _set(() {
      _failed = false;
      _opened = false;
    });
    _web.loadRequest(_wanted);
  }

  Future<void> _back(bool didPop, Object? _) async {
    if (didPop) return;
    if (!_failed && await _web.canGoBack()) {
      await _web.goBack();
    } else {
      await SystemNavigator.pop();
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: false,
    onPopInvokedWithResult: _back,
    child: AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        body: SafeArea(
          child: Stack(
            children: [
              WebViewWidget(controller: _web),
              if (_failed) OfflineView(onRetry: _retry) else if (!_opened) const Center(child: CircularProgressIndicator()),
            ],
          ),
        ),
      ),
    ),
  );
}

class OfflineView extends StatelessWidget {
  const OfflineView({super.key, required this.onRetry});
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final arabic = View.of(context).platformDispatcher.locale.languageCode != 'en';
    return ColoredBox(
      color: Colors.white,
      child: Directionality(
        textDirection: arabic ? TextDirection.rtl : TextDirection.ltr,
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(arabic ? 'تعذر الاتصال' : 'Could not connect', style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 12),
                Text(arabic ? 'تأكد من الانترنت ثم حاول مرة أخرى.' : 'Check your internet, then try again.', textAlign: TextAlign.center),
                const SizedBox(height: 20),
                FilledButton(onPressed: onRetry, child: Text(arabic ? 'حاول مرة أخرى' : 'Try again')),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
