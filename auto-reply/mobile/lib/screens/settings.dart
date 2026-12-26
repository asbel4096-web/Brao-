import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../ui/widgets.dart';

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Screen(title: t('إعدادات النشاط', 'Business settings'), children: [Load('${ref.watch(appProvider).base}/settings', (d) => _Forms(d, key: ValueKey('${d.m('prompt')['version']}${d.m('settings')['retentionDays']}${d.m('settings')['allowedDomains']}${d.m('settings')['shareListingPhone']}')))]);
}

class _Forms extends ConsumerStatefulWidget {
  const _Forms(this.d, {super.key});
  final J d;
  @override
  ConsumerState<_Forms> createState() => _FormsState();
}

class _FormsState extends ConsumerState<_Forms> {
  late final J _set = widget.d.m('settings');
  late final Map<String, String> _p = {for (final k in ['businessName', 'phone', 'address', 'hours', 'website', 'appUrl', 'description']) k: widget.d.m('prompt').s(k)};
  late int _days = _set.d('retentionDays').toInt();
  late String _domains = _set.strings('allowedDomains').join('\n');
  late bool _phone = _set.b('shareListingPhone');
  List<String> _bad = [];
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), on = a.can('tenant_admin'), url = t('رابط كامل يبدأ بـ https://', 'A full link starting with https://');
    Future<void> send(J body) async {
      setState(() => _bad = []);
      try {
        await ref.read(apiProvider).patch('${a.base}/settings', body);
      } on ApiError catch (e) {
        if (mounted) setState(() => _bad = e.fields);
        rethrow;
      }
    }

    Widget box(String k, String label, {String? hint, String? error, bool? ltr, int max = 200, int lines = 1, TextInputType? keyboard}) => TextBox(label, _p[k]!, (v) => _p[k] = v, enabled: on, hint: hint, ltr: ltr, max: max, lines: lines, keyboard: keyboard, error: _bad.contains('prompt.$k') ? error ?? t('قيمة غير مقبولة.', 'This value is not accepted.') : null);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Section(title: t('معلومات النشاط', 'Business information'), note: t('هذه المعلومات المؤكدة هي ما يُسمح للردود بذكره. الحقل الفارغ لا يُذكر أبداً.', 'These verified facts are what replies may state. An empty field is never mentioned.'), children: [
        box('businessName', t('اسم النشاط', 'Business name'), max: 100), box('phone', t('رقم الهاتف', 'Phone number'), ltr: true, max: 40, keyboard: TextInputType.phone, error: t('أرقام فقط، ويمكن + و -', 'Digits only; + and - are allowed.')), box('address', t('العنوان', 'Address')), box('hours', t('أوقات العمل', 'Opening hours')),
        box('website', t('الموقع', 'Website'), ltr: true, hint: url, error: url, max: 300, keyboard: TextInputType.url), box('appUrl', t('رابط تحميل التطبيق', 'App download link'), ltr: true, hint: url, error: url, max: 300, keyboard: TextInputType.url),
        box('description', t('وصف النشاط', 'About the business'), max: 2000, lines: 4, hint: t('يساعد الذكاء الاصطناعي على فهم ما تقدمه.', 'Helps AI understand what you offer.')),
        if (on) Go(t('حفظ المعلومات', 'Save information'), () => send({'prompt': {..._p}}), wide: true, done: t('حُفظت المعلومات.', 'Information saved.'), after: () => reload(ref)),
      ]),
      Section(title: t('الروابط والاحتفاظ بالبيانات', 'Links and data retention'), children: [
        TextBox(t('نطاقات مسموحة في الردود', 'Domains allowed in replies'), _domains, (v) => _domains = v, enabled: on, ltr: true, lines: 3, keyboard: TextInputType.multiline, hint: t('نطاق في كل سطر، مثل example.com. موقعك ورابط تطبيقك مسموحان تلقائياً، وأي رابط آخر يوقف الرد للمراجعة.', 'One per line, such as example.com. Your website and app link are always allowed; any other link holds the reply for review.'), error: _bad.any((x) => x.startsWith('allowedDomains')) ? t('اكتب النطاق وحده دون https://', 'Enter the domain only, without https://') : null),
        Pick(t('حذف التعليقات من هنا بعد', 'Delete comments from here after'), '$_days', {for (final v in {30, 90, 180, 365, _days}.toList()..sort()) '$v': t('$v يوماً', '$v days')}, on ? (v) => setState(() => _days = int.parse(v)) : null, hint: t('ينطبق على التعليقات الجديدة.', 'Applies to new comments.')),
        if (_set.s('listingSource') == 'bratsho_car') Toggle(t('ذكر رقم صاحب الإعلان', "Share the listing's phone number"), _phone, on ? (v) => setState(() => _phone = v) : null, hint: t('عند إيقافه نذكر رقم نشاطك فقط.', 'When off, only your business number is given.')),
        if (on) Go(t('حفظ الإعدادات', 'Save settings'), () => send({'retentionDays': _days, 'allowedDomains': [for (final x in _domains.split(RegExp(r'[\s,]+'))) if (x.isNotEmpty) x], 'shareListingPhone': _phone}), wide: true, done: t('حُفظت الإعدادات.', 'Settings saved.'), after: () => reload(ref)),
      ]),
    ]);
  }
}
