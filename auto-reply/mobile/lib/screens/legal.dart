import 'package:flutter/material.dart';

import '../core/i18n.dart';
import '../core/legal.dart';
import '../ui/widgets.dart';

class LegalScreen extends StatelessWidget {
  const LegalScreen(this.page, {super.key});
  final String page;
  @override
  Widget build(BuildContext context) {
    final p = legal['${page == 'terms' ? 'terms' : 'privacy'}_$lang']!;
    return Screen(title: p.title, note: p.intro, children: [
      for (final (h, body) in p.parts) Padding(padding: const EdgeInsets.only(bottom: 20), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Semantics(header: true, child: Text(h, style: context.text.titleMedium)), const SizedBox(height: 6),
        for (final x in body) if (x is List<String>) for (final i in x) Padding(padding: const EdgeInsetsDirectional.only(bottom: 4, start: 4), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('•  ', style: context.text.bodyMedium), Expanded(child: Text(i, style: context.text.bodyMedium))])) else Text('$x', style: context.text.bodyMedium),
      ])),
    ]);
  }
}
