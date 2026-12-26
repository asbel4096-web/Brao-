import 'package:flutter/material.dart';

import '../core/i18n.dart';
import 'widgets.dart';

typedef Bar = ({String label, List<double> values});

double _nice(double max) {
  if (max <= 0) return 1;
  if (max < 1) return max;
  if (max <= 4) return 4;
  var p = 1.0;
  while (p * 10 <= max) { p *= 10; }
  for (final x in [1, 2, 4, 5, 8, 10]) { if (x * p >= max) return x * p; }
  return max;
}

/// Stacked columns over days. A touch shows the day's numbers, and the same numbers are there as a table.
class Columns extends StatefulWidget {
  const Columns({super.key, required this.title, required this.series, required this.rows, required this.format});
  final String title;
  final List<String> series;
  final List<Bar> rows;
  final String Function(double) format;
  @override
  State<Columns> createState() => _ColumnsState();
}

class _ColumnsState extends State<Columns> {
  int? _at;
  bool _table = false;
  @override
  Widget build(BuildContext context) {
    final c = context.c, colors = [c.bar, c.second], rows = widget.rows, sums = [for (final r in rows) r.values.fold(0.0, (a, b) => a + b)], top = _nice(sums.fold(0.0, (a, b) => a > b ? a : b));
    final at = _at != null && _at! < rows.length ? rows[_at!] : null, small = context.text.labelSmall!.copyWith(color: c.muted), rtl = Directionality.of(context) == TextDirection.rtl;
    Widget swatch(int i) => Container(width: 11, height: 11, margin: const EdgeInsetsDirectional.only(end: 6), decoration: BoxDecoration(color: colors[i], borderRadius: BorderRadius.circular(3)));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [Expanded(flex: 3, child: Text(widget.title, style: context.text.titleSmall)), Flexible(flex: 2, child: TextButton(onPressed: () => setState(() => _table = !_table), child: Text(_table ? t('عرض الرسم', 'Show chart') : t('عرض كجدول', 'Show as table'))))]),
      if (_table)
        ConstrainedBox(constraints: const BoxConstraints(maxHeight: 320), child: SingleChildScrollView(child: Table(border: TableBorder(horizontalInside: BorderSide(color: c.line)), children: [
          TableRow(children: [for (final h in [t('اليوم', 'Day'), ...widget.series]) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(h, style: context.text.labelMedium))]),
          for (final r in rows) TableRow(children: [for (final v in [r.label, ...r.values.map(widget.format)]) Padding(padding: const EdgeInsets.symmetric(vertical: 7), child: Text(v, style: context.text.bodySmall))]),
        ])))
      else if (sums.every((x) => x == 0))
        Container(height: 160, alignment: Alignment.center, decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(12)), child: Muted(t('لا توجد أرقام في هذه الفترة بعد.', 'No numbers for this period yet.')))
      else ...[
        // Always the same height, so the chart does not jump when a day is touched.
        SizedBox(height: MediaQuery.textScalerOf(context).scale(26), child: DefaultTextStyle.merge(style: context.text.labelMedium!.copyWith(color: c.ink), child: Row(children: [
          if (at != null) Padding(padding: const EdgeInsetsDirectional.only(end: 12), child: Text(at.label)),
          if (widget.series.length > 1 || at != null) for (var i = 0; i < widget.series.length; i++) Flexible(child: Padding(padding: const EdgeInsetsDirectional.only(end: 14), child: Row(mainAxisSize: MainAxisSize.min, children: [swatch(i), Flexible(child: Text(at == null ? widget.series[i] : '${widget.series[i]} ${widget.format(at.values[i])}', maxLines: 1, overflow: TextOverflow.ellipsis))]))),
        ]))),
        const SizedBox(height: 6),
        Semantics(
          label: '${widget.title}. ${[for (final r in rows.reversed.take(7)) '${r.label}: ${[for (var i = 0; i < r.values.length; i++) '${widget.series[i]} ${widget.format(r.values[i])}'].join(comma)}'].join('. ')}',
          child: SizedBox(height: 172 + MediaQuery.textScalerOf(context).scale(20), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 46, height: 164, child: Column(mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.end, children: [for (final x in [1.0, 0.5, 0.0]) Text(widget.format(top * x), style: small.copyWith(height: 1, fontSize: 11), maxLines: 1)])),
            const SizedBox(width: 8),
            Expanded(child: LayoutBuilder(builder: (x, box) {
              void touch(Offset p) {
                final i = ((rtl ? box.maxWidth - p.dx : p.dx) / box.maxWidth * rows.length).floor().clamp(0, rows.length - 1);
                if (i != _at) setState(() => _at = i);
              }

              final every = (rows.length / 5).ceil();
              return GestureDetector(
                behavior: HitTestBehavior.opaque, onTapDown: (d) => touch(d.localPosition), onHorizontalDragUpdate: (d) => touch(d.localPosition),
                child: Column(children: [
                  Padding(padding: const EdgeInsets.only(top: 5), child: CustomPaint(size: Size(box.maxWidth, 154), painter: _Plot(rows, top, colors, c.line, c.fill, _at, rtl))),
                  const SizedBox(height: 8),
                  SizedBox(height: MediaQuery.textScalerOf(context).scale(20), child: Stack(children: [for (var i = 0; i < rows.length; i += every) PositionedDirectional(start: i / rows.length * box.maxWidth, child: Text(rows[i].label, style: small.copyWith(fontSize: 11)))])),
                ]),
              );
            })),
          ])),
        ),
      ],
    ]);
  }
}

class _Plot extends CustomPainter {
  _Plot(this.rows, this.top, this.colors, this.line, this.band, this.at, this.rtl);
  final List<Bar> rows;
  final double top;
  final List<Color> colors;
  final Color line, band;
  final int? at;
  final bool rtl;
  @override
  void paint(Canvas canvas, Size s) {
    final step = s.width / rows.length, w = (step - 2).clamp(1.0, 22.0);
    if (at != null) canvas.drawRect(Rect.fromLTWH(rtl ? s.width - (at! + 1) * step : at! * step, 0, step, s.height), Paint()..color = band);
    for (final y in [0.0, 0.5, 1.0]) { canvas.drawLine(Offset(0, y * s.height), Offset(s.width, y * s.height), Paint()..color = line); }
    for (var i = 0; i < rows.length; i++) {
      final x = (rtl ? s.width - (i + 0.5) * step : (i + 0.5) * step) - w / 2, v = rows[i].values, last = v.lastIndexWhere((e) => e > 0);
      var y = s.height;
      for (var k = 0; k < v.length; k++) {
        if (v[k] <= 0) continue;
        final h = (v[k] / top * s.height).clamp(2.0, s.height), r = Radius.circular(k == last ? (w / 2).clamp(0, 4) : 0);
        canvas.drawRRect(RRect.fromRectAndCorners(Rect.fromLTWH(x, y - h, w, h), topLeft: r, topRight: r), Paint()..color = colors[k]);
        y -= h + 2;
      }
    }
  }

  @override
  bool shouldRepaint(_Plot o) => o.rows != rows || o.at != at || o.top != top || o.line != line || o.rtl != rtl;
}

/// Ranked bars. Each carries its number, so no axis is needed.
class Bars extends StatelessWidget {
  const Bars(this.rows, {super.key});
  final List<({String label, num value, String? platform})> rows;
  @override
  Widget build(BuildContext context) {
    final list = rows.where((r) => r.value > 0).toList()..sort((a, b) => b.value.compareTo(a.value));
    if (list.isEmpty) return Muted(t('لا توجد أرقام في هذه الفترة بعد.', 'No numbers for this period yet.'));
    return Column(children: [
      for (final r in list)
        MergeSemantics(child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: Row(children: [
          Expanded(flex: 2, child: Row(children: [if (r.platform != null) Padding(padding: const EdgeInsetsDirectional.only(end: 6), child: PlatformIcon(r.platform!, size: 16)), Expanded(child: Text(r.label, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.bodySmall))])),
          const SizedBox(width: 8),
          Expanded(flex: 3, child: Row(children: [Flexible(child: FractionallySizedBox(alignment: AlignmentDirectional.centerStart, widthFactor: (r.value / list.first.value).clamp(0.02, 1).toDouble(), child: Container(height: 14, decoration: BoxDecoration(color: context.c.bar, borderRadius: const BorderRadiusDirectional.horizontal(end: Radius.circular(4)))))), const SizedBox(width: 8), Text(n(r.value), style: context.text.labelMedium)])),
        ]))),
    ]);
  }
}

/// How much of a limit is used.
class Meter extends StatelessWidget {
  const Meter(this.label, this.used, this.max, this.format, {super.key});
  final String label;
  final num used, max;
  final String Function(num) format;
  @override
  Widget build(BuildContext context) {
    final p = max > 0 ? (used / max).clamp(0.0, 1.0) : (used > 0 ? 1.0 : 0.0), c = context.c, ink = p >= 1 ? c.bad : p >= 0.8 ? c.wait : c.bar;
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: MergeSemantics(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Wrap(alignment: WrapAlignment.spaceBetween, spacing: 12, children: [Text(label, style: context.text.titleSmall), Muted('${format(used)} ${t('من', 'of')} ${format(max)}')]), const SizedBox(height: 6),
        ClipRRect(borderRadius: BorderRadius.circular(6), child: ExcludeSemantics(child: LinearProgressIndicator(value: p.toDouble(), minHeight: 10, color: ink, backgroundColor: c.fill))),
        if (p >= 0.8) Padding(padding: const EdgeInsets.only(top: 4), child: Text(p >= 1 ? t('وصلت إلى الحد', 'Limit reached') : t('اقتربت من الحد', 'Close to the limit'), style: context.text.bodySmall!.copyWith(color: ink))),
      ])),
    );
  }
}
