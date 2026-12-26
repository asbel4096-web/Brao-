import 'package:flutter/material.dart';

/// Bratsho DS 1.0: the colours, type and spacing of Bratsho Car.
class Palette extends ThemeExtension<Palette> {
  const Palette({
    required this.bg, required this.surface, required this.ink, required this.muted, required this.line, required this.fill, required this.brand, required this.onBrand, required this.link, required this.soft,
    required this.ok, required this.okBg, required this.wait, required this.waitBg, required this.bad, required this.badBg, required this.second, required this.bar,
  });
  final Color bg, surface, ink, muted, line, fill, brand, onBrand, link, soft, ok, okBg, wait, waitBg, bad, badBg, second, bar;

  static const light = Palette(
    bg: Color(0xFFF5F7FB), surface: Colors.white, ink: Color(0xFF0B1020), muted: Color(0xFF55637A), line: Color(0xFFE2E8F0), fill: Color(0xFFF1F5F9),
    brand: Color(0xFF1C389C), onBrand: Colors.white, link: Color(0xFF1C389C), soft: Color(0xFFEEF4FF),
    ok: Color(0xFF166A3C), okBg: Color(0xFFE5F5EB), wait: Color(0xFF7A4A00), waitBg: Color(0xFFFFF1D6), bad: Color(0xFFA31322), badBg: Color(0xFFFDE8EA), second: Color(0xFF0AA0A0), bar: Color(0xFF2048C5),
  );
  static const dark = Palette(
    bg: Color(0xFF0B1020), surface: Color(0xFF0F172A), ink: Color(0xFFF8FAFC), muted: Color(0xFF9FB0C7), line: Color(0xFF1E293B), fill: Color(0xFF1E293B),
    brand: Color(0xFF315FE8), onBrand: Colors.white, link: Color(0xFFBDD0FF), soft: Color(0xFF16244D),
    ok: Color(0xFF86E0AA), okBg: Color(0xFF10301F), wait: Color(0xFFFFD48A), waitBg: Color(0xFF3A2A0B), bad: Color(0xFFFFB3BA), badBg: Color(0xFF3D151B), second: Color(0xFF12B3A6), bar: Color(0xFF5C84F6),
  );

  @override
  Palette copyWith() => this;
  @override
  Palette lerp(Palette? other, double t) => t < 0.5 ? this : other ?? this;
}

/// The header of Bratsho Car.
const headerGradient = LinearGradient(begin: Alignment.topRight, end: Alignment.bottomLeft, colors: [Color(0xFF071226), Color(0xFF182D68), Color(0xFF1C389C)]);
const facebookBlue = Color(0xFF1877F2), instagramPink = Color(0xFFE4405F);

TextStyle _s(double size, FontWeight w, double height) => TextStyle(fontSize: size, fontWeight: w, height: height / size, letterSpacing: 0);

ThemeData appTheme(bool dark) {
  final c = dark ? Palette.dark : Palette.light;
  final sizes = TextTheme(
    headlineMedium: _s(24, FontWeight.w800, 34), headlineSmall: _s(20, FontWeight.w800, 28), titleLarge: _s(18, FontWeight.w800, 28), titleMedium: _s(16, FontWeight.w700, 24), titleSmall: _s(15, FontWeight.w700, 22),
    bodyLarge: _s(16, FontWeight.w500, 27), bodyMedium: _s(15, FontWeight.w500, 24), bodySmall: _s(13, FontWeight.w500, 20), labelLarge: _s(15, FontWeight.w700, 22), labelMedium: _s(12, FontWeight.w700, 18), labelSmall: _s(12, FontWeight.w500, 18),
  ).apply(bodyColor: c.ink, displayColor: c.ink);
  // Button and bar styles replace the theme's font, so the styles they are given have to name it.
  final text = sizes.apply(fontFamily: 'Inter', fontFamilyFallback: const ['Tajawal']);
  final radius = BorderRadius.circular(14);
  OutlineInputBorder edge(Color x, [double w = 1]) => OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: x, width: w));
  return ThemeData(
    brightness: dark ? Brightness.dark : Brightness.light,
    colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF1C389C), brightness: dark ? Brightness.dark : Brightness.light, primary: c.brand, onPrimary: c.onBrand, surface: c.surface, onSurface: c.ink, error: c.bad),
    extensions: [c], fontFamily: 'Inter', fontFamilyFallback: const ['Tajawal'], textTheme: text, scaffoldBackgroundColor: c.bg, dividerColor: c.line,
    dividerTheme: DividerThemeData(color: c.line, space: 1, thickness: 1),
    appBarTheme: AppBarTheme(backgroundColor: c.bg, foregroundColor: c.ink, elevation: 0, scrolledUnderElevation: 0, centerTitle: false, titleTextStyle: text.titleLarge),
    inputDecorationTheme: InputDecorationTheme(
      filled: true, fillColor: c.surface, contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13), hintStyle: text.bodyMedium!.copyWith(color: c.muted), errorMaxLines: 3, helperMaxLines: 5, helperStyle: text.bodySmall!.copyWith(color: c.muted),
      border: edge(c.line), enabledBorder: edge(dark ? const Color(0xFF43536B) : const Color(0xFFB6C1D1)), disabledBorder: edge(c.line), focusedBorder: edge(c.brand, 2), errorBorder: edge(c.bad), focusedErrorBorder: edge(c.bad, 2),
    ),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(minimumSize: const Size(48, 48), shape: RoundedRectangleBorder(borderRadius: radius), textStyle: text.labelLarge, disabledBackgroundColor: c.fill, disabledForegroundColor: c.muted)),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(minimumSize: const Size(48, 48), foregroundColor: c.ink, side: BorderSide(color: dark ? const Color(0xFF43536B) : const Color(0xFFB6C1D1)), shape: RoundedRectangleBorder(borderRadius: radius), textStyle: text.labelLarge)),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(minimumSize: const Size(44, 44), foregroundColor: c.link, textStyle: text.labelLarge)),
    checkboxTheme: CheckboxThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5))),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: c.surface, indicatorColor: c.soft, height: 66, surfaceTintColor: Colors.transparent,
      labelTextStyle: WidgetStateProperty.resolveWith((s) => text.labelMedium!.copyWith(fontSize: 12, fontWeight: s.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500, color: s.contains(WidgetState.selected) ? c.link : c.muted)),
      iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(size: 23, color: s.contains(WidgetState.selected) ? c.link : c.muted)),
    ),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: c.surface, showDragHandle: true, surfaceTintColor: Colors.transparent, shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24)))),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, shape: RoundedRectangleBorder(borderRadius: radius)),
  );
}
