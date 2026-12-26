import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/app.dart';
import '../core/external.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/widgets.dart';

const _results = <String, (Tone, String, String)>{
  'found': (Tone.ok, 'تم الربط. فعّل الحسابات التي تريد الرد منها.', 'Connected. Switch on the accounts you want to reply from.'),
  'taken': (Tone.bad, 'هذا الحساب مستخدم في نشاط آخر على المنصة.', 'This account is already used by another business here.'),
  'none_found': (Tone.wait, 'لم نجد صفحة أو حساباً مهنياً تملك صلاحية إدارة تعليقاته. تأكد من صلاحيتك على الصفحة، ومن اختيارها في نافذة ميتا.', "No Page or professional account was found whose comments you can manage. Check your Page role, and that you selected it in Meta's window."),
  'cancelled': (Tone.wait, 'أُلغي الربط ولم يتغير شيء.', 'Connecting was cancelled. Nothing changed.'),
  'expired': (Tone.bad, 'انتهت مهلة الربط. ابدأ من جديد.', 'The connection request expired. Start again.'),
  'forbidden': (Tone.bad, 'ربط الحسابات يحتاج صلاحية مدير.', 'Connecting accounts needs an administrator.'),
  'failed': (Tone.bad, 'لم تكتمل عملية الربط عند ميتا. حاول بعد قليل.', 'Meta did not complete the connection. Try again shortly.'),
};

class AccountsScreen extends ConsumerStatefulWidget {
  const AccountsScreen({super.key});
  @override
  ConsumerState<AccountsScreen> createState() => _AccountsScreenState();
}

class _AccountsScreenState extends ConsumerState<AccountsScreen> {
  String? _result;
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), admin = a.can('tenant_admin'), api = ref.read(apiProvider), r = _results[_result];
    return Screen(title: t('الحسابات المتصلة', 'Connected accounts'), note: t('اربط عن طريق نافذة ميتا الرسمية. لا نطلب كلمة سرك ولا نراها.', "Connect through Meta's official window. We never ask for or see your password."), children: [
      if (r != null) Notice(t(r.$2, r.$3), tone: r.$1),
      Load('${a.base}/accounts', (d) {
        final list = d.list('accounts'), ready = d.m('providers');
        Widget way(String provider, String title, String note, bool on, List<String> icons) => Padding(
          padding: const EdgeInsets.only(bottom: 18),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [for (final i in icons) Padding(padding: const EdgeInsetsDirectional.only(end: 6), child: PlatformIcon(i)), const SizedBox(width: 4), Expanded(child: Text(title, style: context.text.titleSmall))]),
            Padding(padding: const EdgeInsets.only(top: 4, bottom: 10), child: Muted(note)),
            if (on) Go(t('ربط', 'Connect'), () async {
              setState(() => _result = null);
              final x = await connectAccount(api, a.tenant!.s('id'), provider);
              if (mounted) setState(() => _result = x);
              reload(ref);
            }, kind: Kind.plain, icon: LucideIcons.link2, wide: true) else Align(alignment: AlignmentDirectional.centerStart, child: Tag(t('بانتظار ضبط الخادم', 'Not set up on the server'))),
          ]),
        );
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (list.isEmpty) Section(children: [Empty(t('لا يوجد حساب متصل', 'No account is connected'), t('اختر طريقة الربط من الأسفل.', 'Choose how to connect below.'), icon: LucideIcons.link2)]),
          for (final x in list) _account(x, admin),
          if (admin)
            Section(title: t('ربط حساب جديد أو إعادة ربط', 'Connect or reconnect'), note: t('تعمل الردود مع صفحات فيسبوك وحسابات انستغرام المهنية فقط (نشاط تجاري أو صانع محتوى). الحسابات الشخصية غير مدعومة من ميتا.', 'Works with Facebook Pages and Instagram professional accounts (business or creator). Meta does not support personal accounts.'), children: [
              way('facebook', t('صفحة فيسبوك', 'Facebook Page'), t('تحتاج صلاحية إدارة التعليقات على الصفحة.', "You need permission to moderate the Page's comments."), ready.b('facebook'), ['facebook']),
              way('facebook_instagram', t('صفحة فيسبوك مع حساب انستغرام المرتبط بها', 'Facebook Page with its linked Instagram account'), t('الأنسب إذا كان حساب انستغرام مرتبطاً بالصفحة.', 'Best when the Instagram account is linked to the Page.'), ready.b('facebook'), ['facebook', 'instagram']),
              way('instagram', t('حساب انستغرام وحده', 'Instagram account on its own'), t('لحساب مهني غير مرتبط بصفحة فيسبوك.', 'For a professional account that is not linked to a Page.'), ready.b('instagram'), ['instagram']),
            ]),
        ]);
      }),
    ]);
  }

  Widget _account(J x, bool admin) {
    final a = ref.read(appProvider), api = ref.read(apiProvider), path = '${a.base}/accounts/${x.s('id')}', status = x.s('status'), active = status == 'active', deaf = active && !x.b('webhookSubscribed'), name = x.s('name');
    return Section(children: [
      Row(children: [
        PlatformIcon(x.s('platform'), size: 30), const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: context.text.titleSmall), Muted(x.s('username').isEmpty ? pick(platformL[x.s('platform')]) : '\u2066@${x.s('username')}\u2069')])),
        Tag(pick(accountStatusL[status]), tone: active ? Tone.ok : status == 'needs_reconnect' ? Tone.bad : Tone.plain),
      ]),
      if (active) Padding(padding: const EdgeInsets.only(top: 8), child: Muted('${t('طريقة العمل: ', 'How it works: ')}${x.b('automationEnabled') ? pick(modeL[x.s('mode')]) : t('الرد متوقف', 'Replies off')}')),
      if (deaf) Padding(padding: const EdgeInsets.only(top: 10), child: Notice(t('ميتا لم تؤكد إرسال التعليقات لهذا الحساب، فلن يصل شيء حتى تضغط التفعيل.', 'Meta has not confirmed sending comments for this account. Nothing arrives until you turn it on.'), tone: Tone.bad)),
      const SizedBox(height: 10),
      Wrap(spacing: 8, runSpacing: 8, children: [
        if (admin && (status == 'pending_selection' || deaf)) Go(active ? t('تفعيل استقبال التعليقات', 'Turn on receiving') : t('تفعيل', 'Switch on'), () async {
          final r = await api.patch(path, {'activate': true});
          if (mounted) setState(() => _result = r.b('subscribed') ? null : 'failed');
          if (r.b('subscribed')) toast(t('الحساب يعمل الآن على وضعه المختار.', 'The account is on.'));
        }, after: () => reload(ref)),
        if (active || status == 'needs_reconnect') OutlinedButton.icon(icon: const Icon(LucideIcons.settings, size: 18), label: Text(t('الإعدادات', 'Settings')), onPressed: () => context.push('/account/${x.s('id')}')),
        if (admin && status != 'disconnected') TextButton(
          onPressed: () => confirm(context, danger: true, title: t('فصل $name؟', 'Disconnect $name?'), yes: t('فصل الحساب', 'Disconnect'),
            text: t('يتوقف الرد فوراً ونحذف مفتاح الوصول. الردود المنشورة تبقى على فيسبوك وانستغرام.', 'Replies stop at once and the access key is deleted. Published replies stay on Facebook and Instagram.'),
            extra: t('احذف أيضاً تعليقات هذا الحساب وسجلها من هنا. لا يمكن التراجع عن ذلك.', "Also delete this account's comments and history from here. This cannot be undone."),
            onYes: (wipe) async { await api.delete('$path${wipe ? '?data=delete' : ''}'); reload(ref); }),
          child: Text(t('فصل', 'Disconnect')),
        ),
      ]),
    ]);
  }
}
