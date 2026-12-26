/// Both languages side by side, so a text cannot exist in only one of them.
String lang = 'ar';
bool get isArabic => lang == 'ar';
String t(String ar, String en) => isArabic ? ar : en;

typedef L = (String ar, String en);
String pick(L? l) => l == null ? '' : t(l.$1, l.$2);

/// {ar, en} as the server sends it.
String pickJson(Object? v) => v is Map ? '${v[lang] ?? v['ar'] ?? ''}' : '';

String get comma => t('، ', ', ');

/// Latin digits: that is how prices and phone numbers are written in Libya.
String n(num? v) {
  final s = (v ?? 0).toString().split('.');
  final whole = s[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
  return s.length > 1 && s[1] != '0' ? '$whole.${s[1]}' : whole;
}

String usd(num? micros) {
  final v = (micros ?? 0) / 1e6;
  return '\$${v.toStringAsFixed(v > 0 && v < 1 ? 4 : 2)}';
}

const _ar = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const _en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// Libya is two hours ahead of UTC all year.
DateTime? libya(Object? iso) => DateTime.tryParse('$iso')?.toUtc().add(const Duration(hours: 2));
String _day(DateTime d) => '${d.day} ${(isArabic ? _ar : _en)[d.month - 1]}';
String dayKey(DateTime d) => '${d.year}-${'${d.month}'.padLeft(2, '0')}-${'${d.day}'.padLeft(2, '0')}';
String day(String key) => switch (DateTime.tryParse(key)) { final d? => _day(d), _ => key };
String date(Object? iso) => switch (libya(iso)) { final d? => '${_day(d)} ${d.year}', _ => '' };
String time(Object? iso) => switch (libya(iso)) { final d? => '${_day(d)} ${'${d.hour}'.padLeft(2, '0')}:${'${d.minute}'.padLeft(2, '0')}', _ => '' };

final _marks = RegExp('[\u064B-\u0652\u0670\u0640]');

/// So that a search finds a word however it was typed.
String plainText(String s) => s.toLowerCase().replaceAll(_marks, '').replaceAll(RegExp('[أإآٱ]'), 'ا').replaceAll('ة', 'ه').replaceAll('ى', 'ي').replaceAll(RegExp(r'\s+'), ' ').trim();
