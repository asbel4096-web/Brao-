import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/app.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../core/labels.dart';
import '../ui/widgets.dart';

const _all = ['viewer', 'moderator', 'tenant_admin', 'tenant_owner'];

class TeamScreen extends ConsumerStatefulWidget {
  const TeamScreen({super.key});
  @override
  ConsumerState<TeamScreen> createState() => _TeamScreenState();
}

class _TeamScreenState extends ConsumerState<TeamScreen> {
  String _email = '', _role = 'moderator';
  @override
  Widget build(BuildContext context) {
    final a = ref.watch(appProvider), path = '${a.base}/members', api = ref.read(apiProvider), roles = {for (final r in _all) if (roleAtLeast(a.role, r)) r: pick(roleL[r])}, help = {for (final r in _all) r: pick(roleHelp[r])};
    void changed() => reload(ref);
    return Screen(title: t('الفريق', 'Team'), note: t('كل شخص يدخل بحسابه الخاص، ويرى ما تسمح به صلاحيته فقط.', 'Everyone signs in with their own account and sees only what their role allows.'), children: [
      Load(path, (d) {
        final members = d.list('members'), full = members.length >= d.d('max');
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Section(title: t('الأعضاء', 'Members'), note: t('${n(members.length)} من ${n(d.d('max'))} حسب باقتك', '${n(members.length)} of ${n(d.d('max'))} in your plan'), children: [
            for (final m in members) Padding(padding: const EdgeInsets.only(bottom: 14), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(m.s('email'), textDirection: TextDirection.ltr, textAlign: isArabic ? TextAlign.right : TextAlign.left, style: context.text.titleSmall), const SizedBox(height: 6),
              Wrap(spacing: 6, runSpacing: 6, children: [Tag(pick(roleL[m.s('role')])), if (m.b('me')) Tag(t('أنت', 'You'), tone: Tone.blue), if (m.s('status') == 'invited') Tag(t('لم يدخل بعد', 'Not signed in yet'), tone: Tone.wait)]),
              if (roleAtLeast(a.role, m.s('role')) && !m.b('me')) Wrap(children: [
                TextButton(child: Text(t('تغيير الصلاحية', 'Change role')), onPressed: () => openPage<void>(context, _RolePage(m, roles, help))),
                TextButton(style: TextButton.styleFrom(foregroundColor: context.c.bad), child: Text(t('إزالة', 'Remove')), onPressed: () => confirm(context, danger: true, title: t('إزالة ${m.s('email')}؟', 'Remove ${m.s('email')}?'), yes: t('إزالة من الفريق', 'Remove from team'), text: t('يفقد الدخول إلى هذا النشاط فوراً.', 'They lose access to this business at once.'), onYes: (_) async { await api.delete('$path/${m.s('id')}'); changed(); })),
              ]),
            ])),
          ]),
          Section(title: t('دعوة شخص', 'Invite someone'), children: [
            if (full) Notice(t('وصلت إلى عدد أعضاء باقتك.', "Your plan's member limit is reached."), tone: Tone.wait),
            TextBox(t('بريده الإلكتروني', 'Their email'), _email, (v) => setState(() => _email = v), ltr: true, keyboard: TextInputType.emailAddress, hint: t('لا نرسل رسالة. أخبره أن يثبت هذا التطبيق ويدخل بالبريد نفسه.', 'No message is sent. Ask them to install this app and sign in with this email.')),
            Pick(t('الصلاحية', 'Role'), _role, roles, (v) => setState(() => _role = v), help: help, hint: help[_role]),
            Go(t('إضافة الدعوة', 'Add invitation'), full || !_email.contains('@') ? null : () => api.post(path, {'email': _email.trim(), 'role': _role}), wide: true, done: t('أُضيفت الدعوة.', 'Invitation added.'), after: () { if (mounted) setState(() => _email = ''); changed(); }),
          ]),
        ]);
      }),
    ]);
  }
}

class _RolePage extends ConsumerStatefulWidget {
  const _RolePage(this.m, this.roles, this.help);
  final J m;
  final Map<String, String> roles, help;
  @override
  ConsumerState<_RolePage> createState() => _RolePageState();
}

class _RolePageState extends ConsumerState<_RolePage> {
  late String _role = widget.m.s('role');
  @override
  Widget build(BuildContext context) => Screen(title: t('تغيير الصلاحية', 'Change role'), note: widget.m.s('email'), children: [
    Cards(_role, [for (final r in widget.roles.entries) (r.key, r.value, widget.help[r.key]!)], (v) => setState(() => _role = v)), const SizedBox(height: 8),
    Go(t('حفظ الصلاحية', 'Save role'), _role == widget.m.s('role') ? null : () => ref.read(apiProvider).patch('${ref.read(appProvider).base}/members/${widget.m.s('id')}', {'role': _role}), wide: true, done: t('تغيرت الصلاحية.', 'Role changed.'), after: () { reload(ref); Navigator.pop(context); }),
  ]);
}
