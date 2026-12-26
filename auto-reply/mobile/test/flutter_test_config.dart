import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

/// Real letters instead of the test font's squares, so that widths are those of a phone.
Future<void> testExecutable(FutureOr<void> Function() main) async {
  TestWidgetsFlutterBinding.ensureInitialized();
  for (final name in ['Inter', 'Tajawal']) {
    final font = FontLoader(name);
    for (final f in Directory('assets/fonts').listSync().whereType<File>().where((f) => f.path.contains('$name-') && f.path.endsWith('.ttf'))) {
      font.addFont(f.readAsBytes().then((b) => ByteData.sublistView(b)));
    }
    await font.load();
  }
  await main();
}
