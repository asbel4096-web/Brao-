import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../core/theme.dart';

extension Look on BuildContext {
  Palette get c => Theme.of(this).extension<Palette>()!;
  TextTheme get text => Theme.of(this).textTheme;
}

final messenger = GlobalKey<ScaffoldMessengerState>();
void toast(String text, {bool bad = false}) {
  final s = messenger.currentState, c = messenger.currentContext;
  if (s == null || c == null) return;
  s.hideCurrentSnackBar();
  s.showSnackBar(SnackBar(
    backgroundColor: bad ? const Color(0xFF8E1220) : const Color(0xFF0C1A3A),
    content: Row(children: [Icon(bad ? LucideIcons.circleAlert : LucideIcons.circleCheck, color: Colors.white, size: 20), const SizedBox(width: 12), Expanded(child: Text(text, style: const TextStyle(color: Colors.white, fontFamily: 'Inter', fontFamilyFallback: ['Tajawal'], fontSize: 15, height: 1.5)))]),
  ));
}

const _own = <String, L>{
  'closed_server': ('الخادم التجريبي محمي ولا يقبل التطبيق بعد. تواصل مع إدارة المنصة.', 'The trial server is protected and does not accept the app yet. Contact the platform team.'),
  'last_owner': ('أنت المالك الوحيد لنشاط له حسابات متصلة. احذف بياناته من صفحة الأمان أو عيّن مالكاً آخر أولاً.', 'You are the only owner of a business with connected accounts. Delete its data on the Security page or name another owner first.'),
};
String errorText(Object? e, {bool person = false}) {
  final code = e is ApiError ? e.code : 'server_error';
  return pick((code == 'closed_server' || person ? _own[code] : null) ?? errorL[code] ?? errorL['server_error']);
}

enum Tone { plain, blue, ok, wait, bad }

(Color, Color) _tone(BuildContext x, Tone t) => switch (t) { Tone.ok => (x.c.okBg, x.c.ok), Tone.wait => (x.c.waitBg, x.c.wait), Tone.bad => (x.c.badBg, x.c.bad), Tone.blue => (x.c.soft, x.c.link), Tone.plain => (x.c.fill, x.c.muted) };

class Tag extends StatelessWidget {
  const Tag(this.label, {super.key, this.tone = Tone.plain});
  final String label;
  final Tone tone;
  @override
  Widget build(BuildContext context) {
    final (bg, ink) = _tone(context, tone);
    return Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)), child: Text(label, style: context.text.labelMedium!.copyWith(color: ink)));
  }
}

class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.tone = Tone.blue, this.action, this.child});
  final String text;
  final Tone tone;
  final Widget? action, child;
  @override
  Widget build(BuildContext context) {
    final (bg, ink) = _tone(context, tone);
    return Semantics(
      liveRegion: true, container: true,
      child: Container(
        width: double.infinity, margin: const EdgeInsets.only(bottom: 12), padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 2), child: Icon(tone == Tone.ok ? LucideIcons.circleCheck : LucideIcons.circleAlert, size: 20, color: ink)), const SizedBox(width: 10),
          Expanded(child: Material(type: MaterialType.transparency, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(text, style: context.text.bodyMedium!.copyWith(color: ink)), ?child, if (action != null) Padding(padding: const EdgeInsets.only(top: 8), child: action)]))),
        ]),
      ),
    );
  }
}

class Empty extends StatelessWidget {
  const Empty(this.title, this.note, {super.key, this.icon = LucideIcons.messagesSquare, this.action});
  final String title, note;
  final IconData icon;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 40),
    child: Column(children: [
      Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(color: context.c.soft, shape: BoxShape.circle), child: Icon(icon, size: 30, color: context.c.link)), const SizedBox(height: 16),
      Text(title, textAlign: TextAlign.center, style: context.text.titleLarge), const SizedBox(height: 6),
      Text(note, textAlign: TextAlign.center, style: context.text.bodyMedium!.copyWith(color: context.c.muted)), if (action != null) Padding(padding: const EdgeInsets.only(top: 20), child: action),
    ]),
  );
}

/// A block of a screen: title, short note, content.
class Section extends StatelessWidget {
  const Section({super.key, this.title, this.note, this.aside, required this.children});
  final String? title, note;
  final Widget? aside;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity, margin: const EdgeInsets.only(bottom: 14),
    // A Material, so that touches inside the card are seen.
    child: Material(color: context.c.surface, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: context.c.line)), child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (title != null) Row(children: [Expanded(child: Semantics(header: true, child: Text(title!, style: context.text.titleLarge))), if (aside != null) Padding(padding: const EdgeInsetsDirectional.only(start: 8), child: aside)]),
      if (note != null) Padding(padding: const EdgeInsets.only(top: 4), child: Muted(note!)),
      if (title != null || note != null) const SizedBox(height: 14),
      ...children,
    ]))),
  );
}

class Muted extends StatelessWidget {
  const Muted(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Text(text, style: context.text.bodySmall!.copyWith(color: context.c.muted));
}

final _rtl = RegExp('[\u0590-\u08FF]'), _letter = RegExp('[A-Za-z\u0590-\u08FF]');
TextDirection? directionOf(String s) {
  final m = _letter.firstMatch(s);
  return m == null ? null : (_rtl.hasMatch(m[0]!) ? TextDirection.rtl : TextDirection.ltr);
}

/// Text written by people: its own direction, whatever the language of the app.
class Auto extends StatelessWidget {
  const Auto(this.text, {super.key, this.style, this.lines});
  final String text;
  final TextStyle? style;
  final int? lines;
  @override
  Widget build(BuildContext context) => Text(text, style: style, textDirection: directionOf(text), maxLines: lines, overflow: lines == null ? null : TextOverflow.ellipsis);
}

/// A screen: bar, pull to refresh, readable width on tablets.
class Screen extends ConsumerWidget {
  const Screen({super.key, required this.title, required this.children, this.note, this.actions, this.bottom, this.controller, this.floating});
  final String title;
  final String? note;
  final List<Widget> children;
  final List<Widget>? actions;
  final Widget? bottom, floating;
  final ScrollController? controller;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    appBar: AppBar(title: Text(title), actions: actions), floatingActionButton: floating,
    bottomNavigationBar: bottom == null ? null : Material(color: context.c.surface, child: SafeArea(top: false, child: Container(decoration: BoxDecoration(border: Border(top: BorderSide(color: context.c.line))), padding: EdgeInsets.fromLTRB(16, 10, 16, 10 + MediaQuery.viewInsetsOf(context).bottom), child: Center(heightFactor: 1, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 720), child: bottom))))),
    body: Scroll(controller: controller, children: [if (note != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: Text(note!, style: context.text.bodyMedium!.copyWith(color: context.c.muted))), ...children]),
  );
}

class Scroll extends ConsumerWidget {
  const Scroll({super.key, required this.children, this.controller, this.header});
  final List<Widget> children;
  final ScrollController? controller;
  final Widget? header;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final side = ((MediaQuery.sizeOf(context).width - 720) / 2).clamp(16.0, double.infinity);
    return RefreshIndicator(
      onRefresh: () async {
        reload(ref);
        await Future<void>.delayed(const Duration(milliseconds: 600));
      },
      child: ListView(controller: controller, physics: const AlwaysScrollableScrollPhysics(), keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, padding: EdgeInsets.zero, children: [
        ?header,
        Padding(padding: EdgeInsets.fromLTRB(side, 12, side, 28), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)),
      ]),
    );
  }
}

/// Loading, failed and ready in one place. Old numbers stay on the screen while new ones load.
class Load extends ConsumerStatefulWidget {
  const Load(this.path, this.builder, {super.key, this.every, this.rows = 4});
  final String path;
  final Widget Function(J data) builder;
  final Duration? every;
  final int rows;
  @override
  ConsumerState<Load> createState() => _LoadState();
}

class _LoadState extends ConsumerState<Load> {
  Timer? _timer;
  @override
  void initState() {
    super.initState();
    if (widget.every != null) {
      _timer = Timer.periodic(widget.every!, (_) {
        final on = WidgetsBinding.instance.lifecycleState;
        if (mounted && TickerMode.valuesOf(context).enabled && (on == null || on == AppLifecycleState.resumed)) ref.invalidate(jsonProvider(widget.path));
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final q = ref.watch(jsonProvider(widget.path)), d = q.value;
    if (d != null) return widget.builder(d);
    if (q.hasError && !q.isLoading) {
      final e = q.error;
      return Notice(errorText(e), tone: Tone.bad, action: e is ApiError && e.status == 403 ? null : OutlinedButton(onPressed: () => ref.invalidate(jsonProvider(widget.path)), child: Text(t('حاول مرة أخرى', 'Try again'))));
    }
    return Semantics(label: t('جار التحميل', 'Loading'), child: Column(children: [for (var i = 0; i < widget.rows; i++) Container(height: 84, margin: const EdgeInsets.only(bottom: 12), decoration: BoxDecoration(color: context.c.fill, borderRadius: BorderRadius.circular(18)))]));
  }
}

enum Kind { primary, plain, quiet, danger }

/// A button that shows its work and says how it ended.
class Go extends StatefulWidget {
  const Go(this.label, this.onTap, {super.key, this.kind = Kind.primary, this.icon, this.done, this.after, this.wide = false});
  final String label;
  final Future<void> Function()? onTap;
  final Kind kind;
  final IconData? icon;
  final String? done;
  final VoidCallback? after;
  final bool wide;
  @override
  State<Go> createState() => _GoState();
}

class _GoState extends State<Go> {
  bool _busy = false;
  Future<void> _run() async {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => _busy = true);
    // Taken now: a refresh may replace this button before the work ends.
    final done = widget.done, after = widget.after;
    try {
      await widget.onTap!();
      if (done != null) toast(done);
      after?.call();
    } catch (e) {
      toast(errorText(e), bad: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final on = widget.onTap == null || _busy ? null : _run, c = context.c;
    final child = Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
      if (_busy) const Padding(padding: EdgeInsetsDirectional.only(end: 8), child: SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2))) else if (widget.icon != null) Padding(padding: const EdgeInsetsDirectional.only(end: 8), child: Icon(widget.icon, size: 18)),
      Flexible(child: Text(widget.label, textAlign: TextAlign.center)),
    ]);
    final b = switch (widget.kind) {
      Kind.primary => FilledButton(onPressed: on, child: child),
      Kind.plain => OutlinedButton(onPressed: on, child: child),
      Kind.quiet => TextButton(onPressed: on, child: child),
      Kind.danger => OutlinedButton(onPressed: on, style: OutlinedButton.styleFrom(foregroundColor: c.bad, side: BorderSide(color: c.bad)), child: child),
    };
    return widget.wide ? SizedBox(width: double.infinity, child: b) : b;
  }
}

/// Asks first. The error, if any, stays inside the question.
Future<bool> confirm(BuildContext context, {required String title, required String text, required String yes, required Future<void> Function(bool extra) onYes, bool danger = false, String? extra, String Function(Object)? says}) async {
  var ticked = false, busy = false;
  String? bad;
  return await showDialog<bool>(
        context: context,
        builder: (x) => StatefulBuilder(
          builder: (x, set) => AlertDialog(
            backgroundColor: x.c.surface, title: Text(title, style: x.text.titleLarge),
            content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(text, style: x.text.bodyMedium), if (extra != null) Tick(extra, ticked, busy ? null : (v) => set(() => ticked = v)),
              if (bad != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(bad!, style: x.text.bodyMedium!.copyWith(color: x.c.bad))),
            ])),
            actions: [
              TextButton(onPressed: busy ? null : () => Navigator.pop(x, false), child: Text(t('إلغاء', 'Cancel'))),
              FilledButton(
                style: danger ? FilledButton.styleFrom(backgroundColor: const Color(0xFFA31322), foregroundColor: Colors.white) : null,
                onPressed: busy ? null : () async {
                  set(() => busy = true);
                  try {
                    await onYes(ticked);
                    if (x.mounted) Navigator.pop(x, true);
                  } catch (e) {
                    if (x.mounted) set(() { busy = false; bad = says?.call(e) ?? errorText(e); });
                  }
                },
                child: Text(yes),
              ),
            ],
          ),
        ),
      ) ?? false;
}

class Tick extends StatelessWidget {
  const Tick(this.label, this.value, this.onChanged, {super.key});
  final String label;
  final bool value;
  final ValueChanged<bool>? onChanged;
  @override
  Widget build(BuildContext context) => CheckboxListTile(value: value, onChanged: onChanged == null ? null : (v) => onChanged!(v!), title: Text(label, style: context.text.bodyMedium), controlAffinity: ListTileControlAffinity.leading, contentPadding: EdgeInsets.zero, visualDensity: VisualDensity.compact);
}

class Toggle extends StatelessWidget {
  const Toggle(this.label, this.value, this.onChanged, {super.key, this.hint});
  final String label;
  final String? hint;
  final bool value;
  final ValueChanged<bool>? onChanged;
  @override
  Widget build(BuildContext context) => SwitchListTile(value: value, onChanged: onChanged, title: Text(label, style: context.text.titleSmall), subtitle: hint == null ? null : Muted(hint!), contentPadding: EdgeInsets.zero);
}

class Labeled extends StatelessWidget {
  const Labeled(this.label, this.child, {super.key});
  final String label;
  final Widget child;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.only(bottom: 16), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [if (label.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 6), child: ExcludeSemantics(child: Text(label, style: context.text.titleSmall))), child]));
}

/// A text field whose direction follows what is written.
class TextBox extends StatefulWidget {
  const TextBox(this.label, this.value, this.onChanged, {super.key, this.hint, this.error, this.placeholder, this.lines = 1, this.max, this.ltr, this.keyboard, this.enabled = true, this.secret = false, this.autofill, this.controller, this.icon, this.onDone, this.count = false});
  final String label, value;
  final ValueChanged<String> onChanged;
  final String? hint, error, placeholder;
  final int lines;
  final int? max;
  final bool? ltr;
  final TextInputType? keyboard;
  final bool enabled, secret, count;
  final Iterable<String>? autofill;
  final TextEditingController? controller;
  final IconData? icon;
  final VoidCallback? onDone;
  @override
  State<TextBox> createState() => _TextBoxState();
}

class _TextBoxState extends State<TextBox> {
  late final _c = widget.controller ?? TextEditingController(text: widget.value);
  late bool _hidden = widget.secret;
  @override
  void didUpdateWidget(TextBox old) {
    super.didUpdateWidget(old);
    if (widget.controller == null && widget.value != old.value && widget.value != _c.text) _c.text = widget.value;
  }

  @override
  void dispose() {
    if (widget.controller == null) _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final dir = widget.ltr == true ? TextDirection.ltr : directionOf(_c.text);
    return Labeled(
      widget.label,
      Semantics(
        label: widget.label.isEmpty ? widget.placeholder : widget.label,
        child: TextField(
          controller: _c, enabled: widget.enabled, obscureText: _hidden, textDirection: dir, autofillHints: widget.autofill, maxLength: widget.max, minLines: widget.lines, maxLines: widget.lines == 1 ? 1 : 10,
          keyboardType: widget.keyboard ?? (widget.lines > 1 ? TextInputType.multiline : null), autocorrect: widget.ltr != true && !widget.secret, enableSuggestions: !widget.secret, textInputAction: widget.lines > 1 ? null : (widget.onDone == null ? TextInputAction.next : TextInputAction.done),
          buildCounter: (x, {required currentLength, required isFocused, required maxLength}) => widget.count ? Text('$currentLength/$maxLength', style: x.text.bodySmall!.copyWith(color: x.c.muted)) : null,
          onChanged: (v) { setState(() {}); widget.onChanged(v); }, onSubmitted: widget.onDone == null ? null : (_) => widget.onDone!(),
          decoration: InputDecoration(
            hintText: widget.placeholder, helperText: widget.hint, errorText: widget.error, prefixIcon: widget.icon == null ? null : Icon(widget.icon, size: 20),
            suffixIcon: !widget.secret ? null : IconButton(tooltip: _hidden ? t('إظهار كلمة السر', 'Show password') : t('إخفاء كلمة السر', 'Hide password'), icon: Icon(_hidden ? LucideIcons.eye : LucideIcons.eyeOff, size: 20), onPressed: () => setState(() => _hidden = !_hidden)),
          ),
        ),
      ),
    );
  }
}

/// One choice from a list, in a sheet that slides up.
class Pick extends StatelessWidget {
  const Pick(this.label, this.value, this.options, this.onChanged, {super.key, this.hint, this.help});
  final String label, value;
  final Map<String, String> options;
  final Map<String, String>? help;
  final ValueChanged<String>? onChanged;
  final String? hint;
  @override
  Widget build(BuildContext context) => Labeled(
    label,
    Semantics(
      button: true, enabled: onChanged != null, label: label,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onChanged == null ? null : () async {
          final v = await showModalBottomSheet<String>(
            context: context, isScrollControlled: true, useSafeArea: true, useRootNavigator: true,
            builder: (x) => SafeArea(child: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
              if (label.isNotEmpty) Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 8), child: Text(label, style: x.text.titleLarge)),
              for (final o in options.entries) ListTile(title: Text(o.value, style: x.text.bodyLarge), subtitle: help?[o.key] == null ? null : Muted(help![o.key]!), selected: o.key == value, trailing: o.key == value ? Icon(LucideIcons.check, color: x.c.link) : null, onTap: () => Navigator.pop(x, o.key)),
              const SizedBox(height: 12),
            ]))),
          );
          if (v != null && v != value) onChanged!(v);
        },
        child: InputDecorator(decoration: InputDecoration(enabled: onChanged != null, helperText: hint, suffixIcon: const Icon(LucideIcons.chevronDown, size: 20)), child: Text(options[value] ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.bodyMedium)),
      ),
    ),
  );
}

class DayPick extends StatelessWidget {
  const DayPick(this.label, this.value, this.onChanged, {super.key, this.future = false, this.clear = true});
  final String label, value;
  final ValueChanged<String> onChanged;
  final bool future, clear;
  @override
  Widget build(BuildContext context) => Labeled(
    label,
    InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () async {
        final now = DateTime.now(), d = await showDatePicker(context: context, initialDate: DateTime.tryParse(value) ?? now, firstDate: DateTime(2010), lastDate: future ? DateTime(now.year + 10) : now);
        if (d != null) onChanged(dayKey(d));
      },
      child: InputDecorator(decoration: InputDecoration(suffixIcon: value.isEmpty || !clear ? const Icon(LucideIcons.calendar, size: 20) : IconButton(tooltip: t('مسح', 'Clear'), icon: const Icon(LucideIcons.x, size: 18), onPressed: () => onChanged(''))), child: Text(value.isEmpty ? '' : date('${value}T00:00:00Z'))),
    ),
  );
}

/// Large choices that explain themselves.
class Cards extends StatelessWidget {
  const Cards(this.value, this.options, this.onChanged, {super.key});
  final String value;
  final List<(String, String, String)> options;
  final ValueChanged<String>? onChanged;
  @override
  Widget build(BuildContext context) => Column(children: [
    for (final (k, title, note) in options)
      Semantics(
        inMutuallyExclusiveGroup: true, checked: k == value, button: true, enabled: onChanged != null,
        child: Opacity(
          opacity: onChanged == null ? 0.6 : 1,
          child: InkWell(
            borderRadius: BorderRadius.circular(14), onTap: onChanged == null ? null : () => onChanged!(k),
            child: Container(
              width: double.infinity, margin: const EdgeInsets.only(bottom: 8), padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: k == value ? context.c.soft : null, borderRadius: BorderRadius.circular(14), border: Border.all(width: k == value ? 2 : 1, color: k == value ? context.c.brand : context.c.line)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: context.text.titleSmall), Muted(note)]),
            ),
          ),
        ),
      ),
  ]);
}

class Segments extends StatelessWidget {
  const Segments(this.value, this.options, this.onChanged, {super.key, this.badge = const {}});
  final String value;
  final Map<String, String> options;
  final Map<String, int> badge;
  final ValueChanged<String> onChanged;
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 14), padding: const EdgeInsets.all(4), decoration: BoxDecoration(color: context.c.fill, borderRadius: BorderRadius.circular(14)),
    child: Row(children: [
      for (final o in options.entries)
        Expanded(
          child: Semantics(
            selected: o.key == value, button: true,
            child: InkWell(
              borderRadius: BorderRadius.circular(11), onTap: () => onChanged(o.key),
              child: Container(
                constraints: const BoxConstraints(minHeight: 44), alignment: Alignment.center, padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6), decoration: BoxDecoration(color: o.key == value ? context.c.brand : null, borderRadius: BorderRadius.circular(11)),
                child: Text((badge[o.key] ?? 0) > 0 ? '${o.value} (${n(badge[o.key])})' : o.value, textAlign: TextAlign.center, style: context.text.titleSmall!.copyWith(color: o.key == value ? context.c.onBrand : context.c.muted)),
              ),
            ),
          ),
        ),
    ]),
  );
}

/// Facebook and Instagram marks, drawn, so that no picture is loaded.
class PlatformIcon extends StatelessWidget {
  const PlatformIcon(this.platform, {super.key, this.size = 20});
  final String platform;
  final double size;
  @override
  Widget build(BuildContext context) => Semantics(label: pick(platformL[platform]), child: CustomPaint(size: Size.square(size), painter: _Mark(platform == 'facebook')));
}

class _Mark extends CustomPainter {
  const _Mark(this.fb);
  final bool fb;
  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 24);
    if (fb) {
      canvas.drawCircle(const Offset(12, 12), 12, Paint()..color = facebookBlue);
      canvas.drawPath(Path()..moveTo(13.4, 24)..lineTo(13.4, 13.6)..lineTo(16.6, 13.6)..lineTo(17.1, 10)..lineTo(13.4, 10)..lineTo(13.4, 7.8)..cubicTo(13.4, 6.7, 13.9, 6.1, 15.2, 6.1)..lineTo(17.2, 6.1)..lineTo(17.2, 3)..cubicTo(16.8, 2.9, 15.7, 2.8, 14.6, 2.8)..cubicTo(11.6, 2.8, 9.7, 4.5, 9.7, 7.4)..lineTo(9.7, 10)..lineTo(6.5, 10)..lineTo(6.5, 13.6)..lineTo(9.7, 13.6)..lineTo(9.7, 24)..close(), Paint()..color = Colors.white);
    } else {
      final p = Paint()..color = instagramPink..style = PaintingStyle.stroke..strokeWidth = 2.2;
      canvas.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(1.6, 1.6, 20.8, 20.8), const Radius.circular(6)), p);
      canvas.drawCircle(const Offset(12, 12), 4.9, p);
      canvas.drawCircle(const Offset(17.8, 6.2), 1.4, Paint()..color = instagramPink);
    }
  }

  @override
  bool shouldRepaint(_Mark old) => old.fb != fb;
}

IconData forward(BuildContext x) => Directionality.of(x) == TextDirection.rtl ? LucideIcons.chevronLeft : LucideIcons.chevronRight;

/// A row that opens something.
class Item extends StatelessWidget {
  const Item(this.icon, this.title, this.onTap, {super.key, this.note, this.trailing, this.danger = false});
  final IconData icon;
  final String title;
  final String? note;
  final Widget? trailing;
  final VoidCallback? onTap;
  final bool danger;
  @override
  Widget build(BuildContext context) => ListTile(
    onTap: onTap, contentPadding: EdgeInsets.zero, minTileHeight: 52, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    leading: Container(width: 40, height: 40, decoration: BoxDecoration(color: danger ? context.c.badBg : context.c.soft, borderRadius: BorderRadius.circular(12)), child: Icon(icon, size: 20, color: danger ? context.c.bad : context.c.link)),
    title: Text(title, style: context.text.titleSmall!.copyWith(color: danger ? context.c.bad : null)), subtitle: note == null ? null : Muted(note!), trailing: trailing ?? (onTap == null ? null : Icon(forward(context), size: 18, color: context.c.muted)),
  );
}

class Fact extends StatelessWidget {
  const Fact(this.label, this.value, {super.key});
  final String label, value;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 9), decoration: BoxDecoration(border: Border(bottom: BorderSide(color: context.c.line))),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(flex: 2, child: Muted(label)), const SizedBox(width: 10), Expanded(flex: 3, child: Text(value, style: context.text.bodyMedium))]),
  );
}

Future<T?> openPage<T>(BuildContext context, Widget page) => Navigator.of(context, rootNavigator: true).push<T>(MaterialPageRoute(fullscreenDialog: true, builder: (_) => page));
