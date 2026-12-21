import '../../core/i18n/material.dart';

import 'category.dart';

/// ============================================================
///  Dynamic Schema Engine — مصدر الحقيقة الواحد لكل الأقسام.
///
///  مطابق تمامًا لـ lib/category-config.ts في الموقع (نفس مفاتيح Firestore)،
///  مع طبقة احترافية إضافية: أيقونة، مجموعة، وتحقّق (validation) وترتيب.
///
///  • كل شاشة (إنشاء/تعديل/مراجعة/تفاصيل/فلاتر) تشتقّ من هذا الـSchema.
///  • إضافة قسم جديد مستقبلًا = إضافة Schema هنا فقط، بلا تعديل أي شاشة.
///  • المفاتيح (key) تطابق الموقع وFirestore، فلا يتغيّر التخزين ولا التوافق.
///  • كل قسم يعرض حقوله فقط (لا تتسرّب حقول السيارات إلى الزيوت/القطع/الخدمات).
/// ============================================================

/// أنواع حقول الإدخال المدعومة.
enum FieldType {
  text,
  number,
  price,
  textarea,
  select,
  city,
  brand,
  model,
  year,
  phone,
  toggle,
  rating,
  chips,
}

/// مجموعة الحقل (لتقسيم النموذج/العرض لأقسام منطقية).
enum FieldGroup { basic, specs, pricing, location, contact }

extension FieldGroupX on FieldGroup {
  String get label => switch (this) {
        FieldGroup.basic => 'المعلومات الأساسية',
        FieldGroup.specs => 'المواصفات',
        FieldGroup.pricing => 'السعر',
        FieldGroup.location => 'الموقع',
        FieldGroup.contact => 'التواصل',
      };
  IconData get icon => switch (this) {
        FieldGroup.basic => Icons.info_outline_rounded,
        FieldGroup.specs => Icons.tune_rounded,
        FieldGroup.pricing => Icons.sell_outlined,
        FieldGroup.location => Icons.place_outlined,
        FieldGroup.contact => Icons.call_outlined,
      };
}

@immutable
class FieldDef {
  const FieldDef({
    required this.key,
    required this.label,
    required this.type,
    this.required = false,
    this.placeholder,
    this.options = const <String>[],
    this.hint,
    this.icon,
    this.group = FieldGroup.specs,
    this.min,
    this.max,
    this.minLength,
  });

  /// المفتاح المخزَّن في Firestore (يطابق حقل Listing والموقع).
  final String key;
  final String label;
  final FieldType type;
  final bool required;
  final String? placeholder;
  final List<String> options;
  final String? hint;

  /// أيقونة الحقل (إن لم تُحدّد يُختار افتراضي حسب النوع).
  final IconData? icon;

  /// المجموعة المنطقية التي ينتمي إليها الحقل.
  final FieldGroup group;

  /// حدود التحقّق للأرقام/السعر.
  final num? min;
  final num? max;

  /// أدنى طول للنصوص.
  final int? minLength;

  /// الأيقونة الفعلية (المحدّدة أو الافتراضية حسب النوع).
  IconData get resolvedIcon => icon ?? _defaultIcon;

  IconData get _defaultIcon => switch (type) {
        FieldType.price => Icons.payments_outlined,
        FieldType.city => Icons.place_outlined,
        FieldType.brand => Icons.directions_car_outlined,
        FieldType.model => Icons.badge_outlined,
        FieldType.year => Icons.event_outlined,
        FieldType.phone => Icons.call_outlined,
        FieldType.number => Icons.tag_rounded,
        FieldType.textarea => Icons.notes_rounded,
        FieldType.select => Icons.arrow_drop_down_circle_outlined,
        FieldType.toggle => Icons.toggle_on_outlined,
        FieldType.rating => Icons.star_outline_rounded,
        FieldType.chips => Icons.label_outline_rounded,
        FieldType.text => Icons.text_fields_rounded,
      };

  /// يتحقّق من قيمة نصّية ويُرجع رسالة خطأ عربية أو null إن صحّت.
  String? validate(String? raw) {
    final v = (raw ?? '').trim();
    if (required && v.isEmpty) return 'هذا الحقل مطلوب';
    if (v.isEmpty) return null; // اختياري وفارغ → صحيح

    switch (type) {
      case FieldType.number:
        final n = num.tryParse(v);
        if (n == null) return 'أدخل رقمًا صحيحًا';
        if (min != null && n < min!) return 'القيمة صغيرة جدًا';
        if (max != null && n > max!) return 'القيمة كبيرة جدًا';
        break;
      case FieldType.price:
        final n = num.tryParse(v);
        if (n == null || n <= 0) return 'أدخل سعرًا صحيحًا';
        break;
      case FieldType.year:
        final y = int.tryParse(v);
        final now = DateTime.now().year;
        if (y == null) return 'أدخل سنة صحيحة';
        if (y < 1950 || y > now + 1) return 'سنة غير منطقية';
        break;
      case FieldType.phone:
        if (v.length < 9) return 'رقم غير مكتمل';
        break;
      default:
        // رقم تعريف المركبة: 17 خانة بالضبط (حروف لاتينية وأرقام، بلا I/O/Q).
        if (key == 'vin' &&
            !RegExp(r'^[A-HJ-NPR-Z0-9]{17}$').hasMatch(v.toUpperCase())) {
          return 'رقم الشاصي (VIN) يتكوّن من 17 حرفاً ورقماً';
        }
        if (minLength != null && v.length < minLength!) {
          return 'النص قصير جدًا';
        }
    }
    return null;
  }
}

/// نوع الكيان المخزَّن (يطابق entityType في الموقع).
enum EntityType { listing, service }

@immutable
class CategoryFieldConfig {
  const CategoryFieldConfig({
    required this.slug,
    required this.fields,
    required this.entityType,
  });
  final String slug;
  final List<FieldDef> fields;
  final EntityType entityType;

  /// الحقول مجمّعة حسب [FieldGroup] بترتيب الـSchema (لبناء أقسام النموذج/العرض).
  Map<FieldGroup, List<FieldDef>> get grouped {
    final out = <FieldGroup, List<FieldDef>>{};
    for (final f in fields) {
      (out[f.group] ??= <FieldDef>[]).add(f);
    }
    return out;
  }

  /// الحقول الصالحة للتصفية (مشتقّة من الـSchema) — تُستعمل في شاشة الفلاتر
  /// لتوليد عناصر التصفية تلقائيًا لكل قسم دون كود ثابت.
  List<FieldDef> get filterFields => fields
      .where((f) =>
          f.key != 'title' &&
          f.key != 'description' &&
          f.key != 'vin' &&
          // F04: هذه تُفلتر في «حالة السيارة» (شرائح متعدّدة) لا كأقسام منفصلة.
          f.key != 'inspectionStatus' &&
          f.key != 'ownershipTransfer' &&
          f.key != 'mechanicalCondition' &&
          f.type != FieldType.textarea &&
          f.type != FieldType.phone &&
          f.type != FieldType.chips &&
          f.type != FieldType.toggle &&
          f.type != FieldType.rating)
      .toList();
}

// ---------- حقول قابلة لإعادة الاستخدام (مطابقة لـ F في الموقع) ----------
class _F {
  static const title = FieldDef(
      key: 'title',
      label: 'عنوان الإعلان',
      type: FieldType.text,
      required: true,
      minLength: 3,
      icon: Icons.title_rounded,
      group: FieldGroup.basic,
      placeholder: 'اكتب عنوانًا واضحًا');
  static const description = FieldDef(
      key: 'description',
      label: 'الوصف',
      type: FieldType.textarea,
      required: true,
      icon: Icons.notes_rounded,
      group: FieldGroup.basic,
      placeholder: 'اكتب وصفًا تفصيليًا');

  /// وصف اختياري لأقسام البيع (خطوة «الصور والوصف») — يرفع «جودة الإعلان».
  static const descriptionOptional = FieldDef(
      key: 'description',
      label: 'الوصف',
      type: FieldType.textarea,
      icon: Icons.notes_rounded,
      group: FieldGroup.basic,
      placeholder: 'الحالة، الصيانة، أي ملاحظات تهمّ المشتري…');
  static const brand = FieldDef(
      key: 'brand',
      label: 'الماركة',
      type: FieldType.brand,
      icon: Icons.directions_car_outlined,
      group: FieldGroup.specs);
  static const model = FieldDef(
      key: 'model',
      label: 'الموديل',
      type: FieldType.model,
      icon: Icons.badge_outlined,
      group: FieldGroup.specs);
  static const year = FieldDef(
      key: 'year',
      label: 'سنة الصنع',
      type: FieldType.year,
      icon: Icons.event_outlined,
      group: FieldGroup.specs);
  static const condition = FieldDef(
      key: 'condition',
      label: 'الحالة',
      type: FieldType.select,
      options: ['جديد', 'مستعمل'],
      required: true,
      icon: Icons.verified_outlined,
      group: FieldGroup.specs);
  static const price = FieldDef(
      key: 'price',
      label: 'السعر',
      type: FieldType.price,
      required: true,
      icon: Icons.payments_outlined,
      group: FieldGroup.pricing,
      placeholder: 'أدخل السعر');
  static const city = FieldDef(
      key: 'city',
      label: 'المدينة',
      type: FieldType.city,
      required: true,
      icon: Icons.place_outlined,
      group: FieldGroup.location);
  static const phone = FieldDef(
      key: 'phone',
      label: 'رقم التواصل',
      type: FieldType.phone,
      required: true,
      icon: Icons.call_outlined,
      group: FieldGroup.contact,
      placeholder: '091xxxxxxx');
  static const availableNow = FieldDef(
      key: 'availableNow',
      label: 'متاح الآن',
      type: FieldType.toggle,
      icon: Icons.bolt_outlined,
      group: FieldGroup.specs);

  // ----- مشتركة للمركبات -----
  static const engine = FieldDef(
      key: 'engine',
      label: 'حجم المحرك (لتر)',
      type: FieldType.text,
      icon: Icons.settings_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 2.5');
  static const engineCc = FieldDef(
      key: 'engine',
      label: 'سعة المحرك (CC)',
      type: FieldType.text,
      icon: Icons.settings_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 250');
  static const transmission = FieldDef(
      key: 'transmission',
      label: 'ناقل الحركة',
      type: FieldType.select,
      options: ['أوتوماتيك', 'عادي'],
      icon: Icons.sync_alt_rounded,
      group: FieldGroup.specs,
      placeholder: 'اختر ناقل الحركة');
  static const fuel = FieldDef(
      key: 'fuel',
      label: 'نوع الوقود',
      type: FieldType.select,
      options: ['بنزين', 'ديزل', 'كهرباء', 'هجين'],
      icon: Icons.local_gas_station_outlined,
      group: FieldGroup.specs,
      placeholder: 'اختر نوع الوقود');
  /// الوحدة (كم/ميل) تُختار بجانب الحقل وتُحفظ في `mileageUnit` ('km' | 'mi').
  static const mileage = FieldDef(
      key: 'mileage',
      label: 'المسافة المقطوعة',
      type: FieldType.number,
      min: 0,
      icon: Icons.speed_outlined,
      group: FieldGroup.specs,
      placeholder: '0');
  // القيم النصية القديمة (إدخال حرّ) تبقى صالحة وتُعرض كما هي.
  static const color = FieldDef(
      key: 'color',
      label: 'اللون الخارجي',
      type: FieldType.select,
      options: [
        'أبيض', 'أسود', 'فضي', 'رمادي', 'أحمر', 'أزرق', 'أخضر', 'أصفر', //
        'بني', 'بيج', 'برتقالي', 'بنفسجي', 'ذهبي', 'أخرى',
      ],
      icon: Icons.palette_outlined,
      group: FieldGroup.specs,
      placeholder: 'اختر اللون');

  // ----- حقول نموذج «إنشاء إعلان» الجديد (2026-11-20) -----
  static const bodyType = FieldDef(
      key: 'bodyType',
      label: 'نوع الهيكل',
      type: FieldType.select,
      options: [
        'سيدان', 'دفع رباعي', 'كروس أوفر', 'هاتشباك', 'بيك أب', 'كوبيه', //
        'كشف', 'فان', 'ميني فان', 'ستيشن واغن',
      ],
      icon: Icons.directions_car_filled_outlined,
      group: FieldGroup.specs,
      placeholder: 'اختر نوع الهيكل');
  static const registration = FieldDef(
      key: 'registration',
      label: 'حالة الترخيص',
      type: FieldType.select,
      options: ['مسجلة', 'غير مسجلة'],
      icon: Icons.assignment_turned_in_outlined,
      group: FieldGroup.specs,
      placeholder: 'اختر حالة الترخيص');
  static const vin = FieldDef(
      key: 'vin',
      label: 'رقم تعريف المركبة (VIN)',
      type: FieldType.text,
      icon: Icons.qr_code_2_rounded,
      group: FieldGroup.specs,
      placeholder: '17 حرفاً ورقماً');
  static const features = FieldDef(
      key: 'features',
      label: 'المميزات',
      type: FieldType.chips,
      icon: Icons.auto_awesome_outlined,
      group: FieldGroup.specs,
      options: [
        'فتحة سقف',
        'كاميرا خلفية',
        'حساسات خلفية',
        'حساسات أمامية',
        'مرايا كهربائية',
        'نظام ملاحة',
        'مقاعد جلد',
        'مقاعد مدفّأة',
        'بلوتوث',
        'تشغيل بصمة',
        'شاشة لمس',
        'مثبت سرعة',
      ]);
  static const address = FieldDef(
      key: 'address',
      label: 'العنوان التفصيلي',
      type: FieldType.text,
      icon: Icons.location_on_outlined,
      group: FieldGroup.location,
      placeholder: 'الشارع/المنطقة');

  // ----- حقول القسم (مضافة لمطابقة مواصفات كل قسم) -----
  static const importSource = FieldDef(
      key: 'importSource',
      label: 'بلد الاستيراد',
      type: FieldType.select,
      options: [
        'خليجي', 'أمريكي', 'كندي', 'أوروبي', 'ياباني', 'كوري', 'صيني', //
        'محلي', 'أخرى',
      ],
      placeholder: 'اختر بلد المنشأ',
      icon: Icons.public_outlined,
      group: FieldGroup.specs);
  // F04 (2026-12-21): فلاتر السوق الليبي — يعلنها البائع (اختيارية)، وتُعرض للمشتري «حسب البائع».
  static const inspectionStatus = FieldDef(
      key: 'inspectionStatus',
      label: 'فحص السيارة',
      type: FieldType.select,
      options: ['مفحوصة', 'غير مفحوصة'],
      hint: 'حسب البائع — ليس فحصاً من براتشو',
      icon: Icons.fact_check_outlined,
      group: FieldGroup.specs);
  static const ownershipTransfer = FieldDef(
      key: 'ownershipTransfer',
      label: 'نقل الملكية',
      type: FieldType.select,
      options: ['جاهزة للنقل', 'غير جاهزة للنقل'],
      hint: 'الأوراق جاهزة لنقل الملكية فوراً',
      icon: Icons.assignment_turned_in_outlined,
      group: FieldGroup.specs);
  static const mechanicalCondition = FieldDef(
      key: 'mechanicalCondition',
      label: 'الحالة الميكانيكية',
      type: FieldType.select,
      options: ['جاهزة للاستخدام', 'تحتاج صيانة'],
      icon: Icons.build_circle_outlined,
      group: FieldGroup.specs);
  static const customsStatus = FieldDef(
      key: 'customsStatus',
      label: 'حالة الجمرك',
      type: FieldType.select,
      options: ['جمرك مدفوع', 'جمرك غير مدفوع', 'ترانزيت'],
      icon: Icons.receipt_long_outlined,
      group: FieldGroup.specs);
  static const paintStatus = FieldDef(
      key: 'paintStatus',
      label: 'حالة الدهان',
      type: FieldType.select,
      options: ['وكالة (بدون دهان)', 'رشّة', 'دهان جزئي', 'دهان كامل'],
      icon: Icons.format_paint_outlined,
      group: FieldGroup.specs);
  static const seats = FieldDef(
      key: 'seats',
      label: 'عدد المقاعد',
      type: FieldType.number,
      min: 1,
      icon: Icons.event_seat_outlined,
      group: FieldGroup.specs);
  static const payload = FieldDef(
      key: 'payload',
      label: 'الحمولة (طن)',
      type: FieldType.number,
      min: 0,
      icon: Icons.scale_outlined,
      group: FieldGroup.specs);

  // ----- قطع الغيار -----
  static const partName = FieldDef(
      key: 'title',
      label: 'اسم القطعة',
      type: FieldType.text,
      required: true,
      icon: Icons.title_rounded,
      group: FieldGroup.basic);
  static const partCategory = FieldDef(
      key: 'partCategory',
      label: 'نوع القطعة',
      type: FieldType.text,
      icon: Icons.category_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: محرك / فرامل / كهرباء');
  static const compatibleBrand = FieldDef(
      key: 'compatibleBrand',
      label: 'الماركة المتوافقة',
      type: FieldType.text,
      icon: Icons.link_rounded,
      group: FieldGroup.specs,
      placeholder: 'مثال: تويوتا');
  static const compatibleModel = FieldDef(
      key: 'compatibleModel',
      label: 'الموديل المتوافق',
      type: FieldType.text,
      icon: Icons.link_rounded,
      group: FieldGroup.specs,
      placeholder: 'مثال: كامري');
  static const compatibleYear = FieldDef(
      key: 'compatibleYear',
      label: 'سنة التوافق',
      type: FieldType.text,
      icon: Icons.event_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 2015-2020');
  static const originalAftermarket = FieldDef(
      key: 'originalAftermarket',
      label: 'أصلي / تجاري',
      type: FieldType.select,
      options: ['أصلي', 'تجاري (Aftermarket)'],
      icon: Icons.verified_user_outlined,
      group: FieldGroup.specs);
  static const truckBrand = FieldDef(
      key: 'brand',
      label: 'ماركة الشاحنة',
      type: FieldType.text,
      icon: Icons.local_shipping_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: مرسيدس / فولفو');
  static const voltage = FieldDef(
      key: 'voltage',
      label: 'الفولت',
      type: FieldType.text,
      icon: Icons.bolt_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 12V');
  static const usedCondition = FieldDef(
      key: 'condition',
      label: 'حالة الاستعمال',
      type: FieldType.select,
      options: ['ممتازة', 'جيدة جدًا', 'جيدة', 'مقبولة'],
      required: true,
      icon: Icons.build_circle_outlined,
      group: FieldGroup.specs);

  // ----- زيوت وإطارات وكماليات -----
  static const productType = FieldDef(
      key: 'productType',
      label: 'نوع المنتج',
      type: FieldType.select,
      options: ['زيت محرك', 'زيت ناقل حركة', 'مواد مضافة', 'زيت فرامل', 'مبرّد'],
      icon: Icons.opacity_outlined,
      group: FieldGroup.specs);
  static const oilBrand = FieldDef(
      key: 'oilBrand',
      label: 'الماركة',
      type: FieldType.text,
      icon: Icons.business_outlined,
      group: FieldGroup.specs);
  static const viscosity = FieldDef(
      key: 'viscosity',
      label: 'اللزوجة',
      type: FieldType.text,
      icon: Icons.water_drop_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 5W-30');
  static const oilSize = FieldDef(
      key: 'capacity',
      label: 'الحجم',
      type: FieldType.text,
      icon: Icons.local_drink_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 4 لتر');
  static const suitableEngine = FieldDef(
      key: 'suitableEngine',
      label: 'المحرك المناسب',
      type: FieldType.text,
      icon: Icons.settings_suggest_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: بنزين / ديزل');
  static const countryOfOrigin = FieldDef(
      key: 'countryOfOrigin',
      label: 'بلد المنشأ',
      type: FieldType.text,
      icon: Icons.public_outlined,
      group: FieldGroup.specs);
  static const accessoryBrand = FieldDef(
      key: 'brand',
      label: 'الماركة',
      type: FieldType.text,
      icon: Icons.business_outlined,
      group: FieldGroup.specs);
  static const tireType = FieldDef(
      key: 'tireType',
      label: 'نوع الإطار',
      type: FieldType.select,
      options: ['صيفية', 'شتوية', 'لكل الفصول', 'رياضية', 'off-road'],
      icon: Icons.trip_origin_outlined,
      group: FieldGroup.specs);
  static const tireBrand = FieldDef(
      key: 'brand',
      label: 'الماركة',
      type: FieldType.text,
      icon: Icons.business_outlined,
      group: FieldGroup.specs);
  static const tireSize = FieldDef(
      key: 'tireSize',
      label: 'مقاس الإطار',
      type: FieldType.text,
      icon: Icons.straighten_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 215/60 R16');
  static const rimSize = FieldDef(
      key: 'rimSize',
      label: 'مقاس الجنط',
      type: FieldType.text,
      icon: Icons.album_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 16 إنش');

  // ----- الخدمات -----
  static const serviceType = FieldDef(
      key: 'serviceType',
      label: 'نوع الخدمة',
      type: FieldType.text,
      required: true,
      icon: Icons.miscellaneous_services_outlined,
      group: FieldGroup.specs,
      placeholder: 'اكتب نوع الخدمة');
  static const experience = FieldDef(
      key: 'experience',
      label: 'سنوات الخبرة',
      type: FieldType.number,
      min: 0,
      icon: Icons.workspace_premium_outlined,
      group: FieldGroup.specs);
  static const coveredCities = FieldDef(
      key: 'coverageAreas',
      label: 'المدن المغطّاة',
      type: FieldType.text,
      icon: Icons.map_outlined,
      group: FieldGroup.location,
      placeholder: 'المدن التي تغطيها الخدمة');
  static const available24h = FieldDef(
      key: 'available24h',
      label: 'خدمة 24 ساعة',
      type: FieldType.toggle,
      icon: Icons.schedule_rounded,
      group: FieldGroup.specs);
  static const workshopName = FieldDef(
      key: 'title',
      label: 'اسم الورشة',
      type: FieldType.text,
      required: true,
      icon: Icons.store_outlined,
      group: FieldGroup.basic);
  static const services = FieldDef(
      key: 'services',
      label: 'الخدمات المقدّمة',
      type: FieldType.text,
      icon: Icons.build_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: صيانة دورية، فرامل، تكييف');
  static const workingHours = FieldDef(
      key: 'workingHours',
      label: 'ساعات العمل',
      type: FieldType.text,
      icon: Icons.access_time_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 9 صباحًا - 8 مساءً');
  static const mobileService = FieldDef(
      key: 'mobileService',
      label: 'خدمة متنقلة',
      type: FieldType.toggle,
      icon: Icons.directions_car_filled_outlined,
      group: FieldGroup.specs);
  static const serviceName = FieldDef(
      key: 'title',
      label: 'اسم الخدمة',
      type: FieldType.text,
      required: true,
      icon: Icons.title_rounded,
      group: FieldGroup.basic);

  // ----- ساحبة -----
  static const towType = FieldDef(
      key: 'towType',
      label: 'نوع السطحة',
      type: FieldType.select,
      options: ['سطحة عادية', 'سطحة هيدروليك', 'ونش', 'سحب ثقيل'],
      icon: Icons.fire_truck_outlined,
      group: FieldGroup.specs);
  static const towCapacity = FieldDef(
      key: 'towCapacity',
      label: 'الحمولة/السعة',
      type: FieldType.text,
      icon: Icons.scale_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: حتى 3 طن');

  // ----- سيارات الحوادث -----
  static const damageLevel = FieldDef(
      key: 'damageLevel',
      label: 'مستوى الضرر',
      type: FieldType.select,
      options: ['خفيف', 'متوسط', 'بالغ', 'كلي'],
      icon: Icons.report_gmailerrorred_outlined,
      group: FieldGroup.specs);
  static const engineCondition = FieldDef(
      key: 'engineCondition',
      label: 'حالة المحرك',
      type: FieldType.select,
      options: ['يعمل', 'لا يعمل', 'يحتاج صيانة'],
      icon: Icons.settings_outlined,
      group: FieldGroup.specs);
  static const transmissionCondition = FieldDef(
      key: 'transmissionCondition',
      label: 'حالة ناقل الحركة',
      type: FieldType.select,
      options: ['يعمل', 'لا يعمل', 'يحتاج صيانة'],
      icon: Icons.sync_alt_rounded,
      group: FieldGroup.specs);
  static const runningCondition = FieldDef(
      key: 'runningCondition',
      label: 'حالة التشغيل',
      type: FieldType.select,
      options: ['يمشي', 'لا يمشي'],
      icon: Icons.directions_car_outlined,
      group: FieldGroup.specs);

  // ----- دراجات -----
  static const bikeBrand = FieldDef(
      key: 'brand',
      label: 'الماركة',
      type: FieldType.text,
      icon: Icons.directions_bike_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: Honda / Giant');
  static const bikeModel = FieldDef(
      key: 'model',
      label: 'الموديل',
      type: FieldType.text,
      icon: Icons.badge_outlined,
      group: FieldGroup.specs);
  static const bicycleType = FieldDef(
      key: 'bikeType',
      label: 'النوع',
      type: FieldType.select,
      options: ['جبلية', 'سباق', 'مدينة', 'كهربائية', 'أطفال'],
      required: true,
      icon: Icons.pedal_bike_outlined,
      group: FieldGroup.specs);
  static const frameSize = FieldDef(
      key: 'frameSize',
      label: 'مقاس الإطار',
      type: FieldType.text,
      icon: Icons.straighten_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 26" أو L');

  // ----- فئات جديدة (2026-12-17) -----
  static const operatingHours = FieldDef(
      key: 'operatingHours',
      label: 'ساعات التشغيل',
      type: FieldType.number,
      min: 0,
      icon: Icons.timer_outlined,
      group: FieldGroup.specs);
  static const operatingWeight = FieldDef(
      key: 'operatingWeight',
      label: 'وزن التشغيل (طن)',
      type: FieldType.number,
      min: 0,
      icon: Icons.scale_outlined,
      group: FieldGroup.specs);
  static const engineType = FieldDef(
      key: 'engineType',
      label: 'نوع المحرك',
      type: FieldType.select,
      options: ['ديزل', 'بنزين', 'كهربائي', 'هجين'],
      icon: Icons.settings_outlined,
      group: FieldGroup.specs,
      placeholder: 'اختر نوع المحرك');
  static const enginePower = FieldDef(
      key: 'enginePower',
      label: 'قوة المحرك (حصان)',
      type: FieldType.number,
      min: 0,
      icon: Icons.bolt_outlined,
      group: FieldGroup.specs);
  static const lengthMeters = FieldDef(
      key: 'lengthMeters',
      label: 'الطول (متر)',
      type: FieldType.number,
      min: 0,
      icon: Icons.straighten_outlined,
      group: FieldGroup.specs);
  static const axles = FieldDef(
      key: 'axles',
      label: 'عدد المحاور',
      type: FieldType.number,
      min: 1,
      max: 10,
      icon: Icons.tire_repair_outlined,
      group: FieldGroup.specs);
  static const loadCapacity = FieldDef(
      key: 'loadCapacity',
      label: 'السعة التحميلية (طن)',
      type: FieldType.number,
      min: 0,
      icon: Icons.scale_outlined,
      group: FieldGroup.specs);
  static const plateNumber = FieldDef(
      key: 'plateNumber',
      label: 'رقم اللوحة',
      type: FieldType.text,
      required: true,
      icon: Icons.pin_outlined,
      group: FieldGroup.specs);
  static const plateType = FieldDef(
      key: 'plateType',
      label: 'نوع اللوحة',
      type: FieldType.select,
      options: ['خصوصي', 'نقل', 'أجرة', 'دراجة نارية'],
      icon: Icons.badge_outlined,
      group: FieldGroup.specs,
      placeholder: 'اختر نوع اللوحة');
  static const plateCity = FieldDef(
      key: 'plateCity',
      label: 'مدينة اللوحة',
      type: FieldType.city,
      icon: Icons.place_outlined,
      group: FieldGroup.specs);
  static const batteryCapacity = FieldDef(
      key: 'batteryCapacity',
      label: 'سعة البطارية',
      type: FieldType.text,
      icon: Icons.battery_charging_full_outlined,
      group: FieldGroup.specs,
      placeholder: 'مثال: 48V 20Ah');
  static const rangeKm = FieldDef(
      key: 'rangeKm',
      label: 'المدى (كم)',
      type: FieldType.number,
      min: 0,
      icon: Icons.route_outlined,
      group: FieldGroup.specs);
  static const topSpeed = FieldDef(
      key: 'topSpeed',
      label: 'السرعة القصوى (كم/س)',
      type: FieldType.number,
      min: 0,
      icon: Icons.speed_outlined,
      group: FieldGroup.specs);
  static const modificationType = FieldDef(
      key: 'modificationType',
      label: 'نوع التعديل',
      type: FieldType.select,
      options: ['منحدر كرسي', 'رافعة كرسي', 'تحكم يدوي', 'أخرى'],
      icon: Icons.accessible_outlined,
      group: FieldGroup.specs,
      placeholder: 'اختر نوع التعديل');
  static const modificationNotes = FieldDef(
      key: 'modificationNotes',
      label: 'ملاحظات التعديل',
      type: FieldType.textarea,
      icon: Icons.notes_rounded,
      group: FieldGroup.specs);
  static const technicalSpecs = FieldDef(
      key: 'technicalSpecs',
      label: 'المواصفات الفنية',
      type: FieldType.textarea,
      icon: Icons.engineering_outlined,
      group: FieldGroup.specs);
}

// ======================= مخططات الأقسام (18 قسمًا) =======================
// كل قسم يحوي حقوله فقط. المفاتيح تطابق الموقع/Firestore.

// --- المركبات ---
const _carFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.condition, _F.year, _F.mileage,
  _F.bodyType, _F.engine, _F.fuel, _F.transmission, _F.color,
  _F.importSource, _F.registration, _F.vin, _F.customsStatus,
  _F.paintStatus, _F.inspectionStatus, _F.ownershipTransfer,
  _F.mechanicalCondition, _F.features, _F.descriptionOptional, _F.price,
  _F.city, _F.phone,
];

const _motorcycleFields = <FieldDef>[
  _F.title, _F.bikeBrand, _F.bikeModel, _F.year, _F.engineCc, _F.mileage,
  _F.condition, _F.registration, _F.descriptionOptional, _F.price, _F.city,
  _F.phone,
];

const _busFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.seats, _F.engine, _F.mileage,
  _F.condition, _F.registration, _F.vin, _F.descriptionOptional, _F.price,
  _F.city, _F.phone,
];

const _truckFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.payload, _F.engine, _F.mileage,
  _F.condition, _F.registration, _F.vin, _F.descriptionOptional, _F.price,
  _F.city, _F.phone,
];

const _bicycleFields = <FieldDef>[
  _F.title, _F.bikeBrand, _F.bicycleType, _F.frameSize, _F.condition,
  _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

// --- قطع الغيار ---
const _carPartsFields = <FieldDef>[
  _F.partName, _F.partCategory, _F.compatibleBrand, _F.compatibleModel,
  _F.compatibleYear, _F.condition, _F.originalAftermarket,
  _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

const _truckPartsFields = <FieldDef>[
  _F.partName, _F.truckBrand, _F.compatibleModel, _F.condition,
  _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

const _electricPartsFields = <FieldDef>[
  _F.partName, _F.compatibleBrand, _F.voltage, _F.condition,
  _F.originalAftermarket, _F.descriptionOptional, _F.price, _F.city,
  _F.phone,
];

const _usedPartsFields = <FieldDef>[
  _F.partName, _F.compatibleBrand, _F.compatibleModel, _F.usedCondition,
  _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

// --- المنتجات ---
const _oilsFields = <FieldDef>[
  _F.title, _F.productType, _F.oilBrand, _F.viscosity, _F.oilSize,
  _F.suitableEngine, _F.countryOfOrigin, _F.condition, _F.descriptionOptional,
  _F.price, _F.city, _F.phone,
];

const _accessoriesFields = <FieldDef>[
  _F.title, _F.accessoryBrand, _F.condition, _F.descriptionOptional,
  _F.price, _F.city, _F.phone,
];

const _tiresFields = <FieldDef>[
  _F.title, _F.tireType, _F.tireBrand, _F.tireSize, _F.rimSize, _F.condition,
  _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

// --- الخدمات (كل خدمة مخطّط مستقل) ---
const _mobileMechanicFields = <FieldDef>[
  _F.serviceName, _F.serviceType, _F.experience, _F.coveredCities,
  _F.available24h, _F.phone, _F.description,
];

const _workshopFields = <FieldDef>[
  _F.workshopName, _F.services, _F.city, _F.address, _F.workingHours,
  _F.phone, _F.description,
];

const _autoElectricFields = <FieldDef>[
  _F.serviceName, _F.serviceType, _F.mobileService, _F.city, _F.phone,
  _F.description,
];

const _bodyworkFields = <FieldDef>[
  _F.serviceName, _F.serviceType, _F.city, _F.phone, _F.description,
];

// --- الإنقاذ ---
const _towFields = <FieldDef>[
  _F.serviceName, _F.towType, _F.towCapacity, _F.coveredCities,
  _F.availableNow, _F.price, _F.phone,
];

// --- خاص ---
const _accidentFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.damageLevel, _F.engineCondition,
  _F.transmissionCondition, _F.runningCondition, _F.registration, _F.vin,
  _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

// --- فئات جديدة (2026-12-17) ---
const _heavyMachineryFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.operatingHours, _F.condition,
  _F.engineType, _F.operatingWeight, _F.descriptionOptional, _F.price,
  _F.city, _F.phone,
];

const _marineFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.enginePower, _F.lengthMeters,
  _F.condition, _F.descriptionOptional, _F.price, _F.city,
  _F.phone,
];

const _caravansTrailersFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.condition, _F.axles,
  _F.loadCapacity, _F.lengthMeters, _F.descriptionOptional, _F.price,
  _F.city, _F.phone,
];

const _agriculturalFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.enginePower, _F.operatingHours,
  _F.condition, _F.descriptionOptional, _F.price, _F.city,
  _F.phone,
];

const _numberPlatesFields = <FieldDef>[
  _F.title, _F.plateNumber, _F.plateType, _F.plateCity,
  _F.descriptionOptional, _F.price, _F.phone,
];

const _eMobilityFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.year, _F.condition, _F.batteryCapacity,
  _F.rangeKm, _F.topSpeed, _F.descriptionOptional, _F.price,
  _F.city, _F.phone,
];

const _accessibleVehiclesFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.condition, _F.year, _F.mileage,
  _F.bodyType, _F.engine, _F.fuel, _F.transmission, _F.color,
  _F.importSource, _F.registration, _F.vin, _F.customsStatus,
  _F.paintStatus, _F.inspectionStatus, _F.ownershipTransfer, // F04
  _F.mechanicalCondition, _F.features, _F.modificationType,
  _F.modificationNotes, _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

const _workshopEquipmentFields = <FieldDef>[
  _F.title, _F.brand, _F.model, _F.condition, _F.technicalSpecs,
  _F.descriptionOptional, _F.price, _F.city, _F.phone,
];

/// الأقسام الأربعة الجديدة للقطع: نفس قطع السيارات بلا «نوع القطعة»
/// (النوع صار فئة فرعية).
const _newPartsFields = <FieldDef>[
  _F.partName, _F.compatibleBrand, _F.compatibleModel, _F.compatibleYear,
  _F.condition, _F.originalAftermarket, _F.descriptionOptional, _F.price,
  _F.city, _F.phone,
];

// معرض/خدمات المركبات (موجود مسبقًا، خارج الأقسام الـ18 لكن نُبقيه).
const _dealerFields = <FieldDef>[
  FieldDef(
      key: 'title',
      label: 'اسم المعرض',
      type: FieldType.text,
      required: true,
      icon: Icons.storefront_outlined,
      group: FieldGroup.basic),
  _F.description,
  _F.city,
  _F.address,
  _F.phone,
];

// ---------- الخريطة حسب slug (مطابقة لـ BY_SLUG في الموقع) ----------
const Map<String, (List<FieldDef>, EntityType)> _bySlug = {
  'cars': (_carFields, EntityType.listing),
  'motorcycles': (_motorcycleFields, EntityType.listing),
  'buses': (_busFields, EntityType.listing),
  'trucks': (_truckFields, EntityType.listing),
  'bicycles': (_bicycleFields, EntityType.listing),
  'car-parts': (_carPartsFields, EntityType.listing),
  'truck-parts': (_truckPartsFields, EntityType.listing),
  'electric-parts': (_electricPartsFields, EntityType.listing),
  'used-parts': (_usedPartsFields, EntityType.listing),
  'accessories': (_accessoriesFields, EntityType.listing),
  'oils': (_oilsFields, EntityType.listing),
  'tires': (_tiresFields, EntityType.listing),
  'mobile-mechanic': (_mobileMechanicFields, EntityType.service),
  'workshops': (_workshopFields, EntityType.service),
  'auto-electric': (_autoElectricFields, EntityType.service),
  'bodywork': (_bodyworkFields, EntityType.service),
  'tow-truck': (_towFields, EntityType.service),
  'accident-cars': (_accidentFields, EntityType.listing),
  'vehicle-services': (_dealerFields, EntityType.listing),
  'heavy-machinery': (_heavyMachineryFields, EntityType.listing),
  'marine': (_marineFields, EntityType.listing),
  'caravans-trailers': (_caravansTrailersFields, EntityType.listing),
  'agricultural': (_agriculturalFields, EntityType.listing),
  'number-plates': (_numberPlatesFields, EntityType.listing),
  'e-mobility': (_eMobilityFields, EntityType.listing),
  'accessible-vehicles': (_accessibleVehiclesFields, EntityType.listing),
  'workshop-equipment': (_workshopEquipmentFields, EntityType.listing),
  'moto-bus-parts': (_newPartsFields, EntityType.listing),
  'lighting': (_newPartsFields, EntityType.listing),
  'body-parts': (_newPartsFields, EntityType.listing),
  'suspension-brakes': (_newPartsFields, EntityType.listing),
};

/// كل مفاتيح الحقول الديناميكية في كل الأقسام (+ وحدة المسافة) — الإعلانات تحفظها في
/// المستوى الأعلى للمستند، و[Listing] يقرؤها منه إلى `attributes` (صفحة الإعلان والتعديل).
final Set<String> kDynamicFieldKeys = {
  for (final e in _bySlug.values)
    for (final f in e.$1) f.key,
  'mileageUnit',
  // خرجتا من نماذج الإكسسوارات/القطع لكن إعلانات قديمة تحمل قيمهما فتبقيان معروضتين.
  'accessoryCategory',
  'partCategory',
  'subcategory',
  'plateOwnershipDeclared',
};

(List<FieldDef>, EntityType) _defaultForGroup(String group) {
  switch (group) {
    case 'vehicles':
      return (_carFields, EntityType.listing);
    case 'parts':
      return (_carPartsFields, EntityType.listing);
    case 'services':
      return (_workshopFields, EntityType.service);
    default:
      return (_dealerFields, EntityType.listing);
  }
}

/// يُرجع إعداد الحقول الكامل لقسم ما (بالـslug أو الاسم العربي).
CategoryFieldConfig getCategoryConfig(String slugOrName) {
  final cat = categoryBySlug(slugOrName) ?? categoryByName(slugOrName);
  if (cat == null) {
    final d = _defaultForGroup('special');
    return CategoryFieldConfig(slug: slugOrName, fields: d.$1, entityType: d.$2);
  }
  final cfg = _bySlug[cat.slug] ?? _defaultForGroup(cat.group);
  return CategoryFieldConfig(slug: cat.slug, fields: cfg.$1, entityType: cfg.$2);
}
