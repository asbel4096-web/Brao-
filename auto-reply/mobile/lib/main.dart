import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/app.dart';
import 'core/theme.dart';
import 'router.dart';
import 'ui/widgets.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  LicenseRegistry.addLicense(() async* {
    for (final f in ['Inter', 'Tajawal']) {
      yield LicenseEntryWithLineBreaks([f], await rootBundle.loadString('assets/fonts/OFL-$f.txt'));
    }
  });
  runApp(ProviderScope(retry: (_, _) => null, child: const AutoReplyApp()));
}

class AutoReplyApp extends ConsumerStatefulWidget {
  const AutoReplyApp({super.key});
  @override
  ConsumerState<AutoReplyApp> createState() => _AutoReplyAppState();
}

class _AutoReplyAppState extends ConsumerState<AutoReplyApp> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final push = ref.read(pushProvider);
      push.onOpen = (route, tenant) => ref.read(openLaterProvider).go(route, tenant);
      push.onMessage = (title, body, route, tenant) {
        reload(ref);
        toast('$title. $body');
      };
      ref.read(appProvider.notifier).start();
    });
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(appProvider.select((s) => s.lang)), mode = ref.watch(appProvider.select((s) => s.mode));
    // Texts are chosen while building, so a new language builds every screen again.
    ref.listen(appProvider.select((s) => s.lang), (_, _) => WidgetsBinding.instance.addPostFrameCallback((_) => _buildAll(context as Element)));
    return MaterialApp.router(
      title: 'رد براتشو', debugShowCheckedModeBanner: false, scaffoldMessengerKey: messenger, theme: appTheme(false), darkTheme: appTheme(true), themeMode: mode, locale: Locale(lang),
      supportedLocales: const [Locale('ar'), Locale('en')], localizationsDelegates: GlobalMaterialLocalizations.delegates, routerConfig: ref.watch(routerProvider),
    );
  }

  static void _buildAll(Element e) {
    e.markNeedsBuild();
    e.visitChildren(_buildAll);
  }
}
