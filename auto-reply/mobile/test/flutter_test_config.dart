import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Real letters and icons instead of the test font's squares, so that widths are those of a phone.
Future<void> testExecutable(FutureOr<void> Function() main) async {
  TestWidgetsFlutterBinding.ensureInitialized();
  for (final f in jsonDecode(await rootBundle.loadString('FontManifest.json')) as List) {
    final font = FontLoader(f['family'] as String);
    for (final x in f['fonts'] as List) { font.addFont(rootBundle.load(x['asset'] as String)); }
    await font.load();
  }
  await main();
}
