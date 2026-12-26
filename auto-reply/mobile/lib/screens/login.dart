import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/app.dart';
import '../core/auth.dart';
import '../core/i18n.dart';
import '../core/theme.dart';
import '../ui/widgets.dart';
import 'shell.dart';

enum _View { signIn, signUp, reset }

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  _View _view = _View.signIn;
  String _email = '', _pass = '';
  String? _bad, _good;
  bool _busy = false;

  String _say(Object e) {
    if (e is! AuthError) return errorText(e);
    return switch (e.code) {
      'INVALID_LOGIN_CREDENTIALS' || 'INVALID_PASSWORD' || 'EMAIL_NOT_FOUND' || 'INVALID_EMAIL' || 'MISSING_PASSWORD' || 'MISSING_EMAIL' => t('البريد أو كلمة السر غير صحيحة.', 'The email or password is not correct.'),
      'EMAIL_EXISTS' => t('هذا البريد لديه حساب. اختر تسجيل الدخول.', 'This email already has an account. Choose sign in.'),
      'WEAK_PASSWORD' || 'PASSWORD_DOES_NOT_MEET_REQUIREMENTS' => t('اختر كلمة سر من 8 أحرف على الأقل.', 'Choose a password of at least 8 characters.'),
      'TOO_MANY_ATTEMPTS_TRY_LATER' => t('محاولات كثيرة. انتظر قليلاً ثم حاول.', 'Too many attempts. Wait a little, then try again.'),
      'USER_DISABLED' => t('هذا الحساب موقوف.', 'This account is disabled.'),
      'MFA' => t('حسابك يستخدم التحقق بخطوتين، وهو غير مدعوم هنا بعد.', 'Your account uses two-step verification, which is not supported here yet.'),
      'OFFLINE' => t('تعذر الاتصال. تأكد من الانترنت ثم حاول.', 'Could not connect. Check your internet, then try again.'),
      _ => _view == _View.signUp ? t('لم يكتمل إنشاء الحساب. حاول مرة أخرى.', 'Your account was not created. Try again.') : t('لم يكتمل تسجيل الدخول. حاول مرة أخرى.', 'Signing in did not complete. Try again.'),
    };
  }

  Future<void> _submit() async {
    if (_busy) return;
    final email = _email.trim(), auth = ref.read(apiProvider).auth;
    if (!RegExp(r'^\S+@\S+\.\S+$').hasMatch(email)) return setState(() => _bad = t('اكتب بريدك الإلكتروني.', 'Enter your email.'));
    if (_view == _View.signUp && _pass.length < 8) return setState(() => _bad = _say(AuthError('WEAK_PASSWORD')));
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() { _busy = true; _bad = _good = null; });
    try {
      switch (_view) {
        case _View.signIn:
          await auth.signIn(email, _pass);
          TextInput.finishAutofillContext();
          await ref.read(appProvider.notifier).enter(first: true);
        case _View.signUp:
          await auth.signUp(email, _pass);
          _view = _View.signIn;
          _good = t('أنشأنا الحساب. افتح رسالة التأكيد في بريدك، ثم سجل الدخول.', 'Your account is ready. Open the confirmation message in your inbox, then sign in.');
        case _View.reset:
          await auth.resetPassword(email);
          _good = t('إذا كان لهذا البريد حساب فستصله رسالة لتغيير كلمة السر.', 'If this email has an account, a message to change the password is on its way.');
      }
    } catch (e) {
      _bad = _say(e);
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final title = switch (_view) { _View.signIn => t('تسجيل الدخول', 'Sign in'), _View.signUp => t('إنشاء حساب', 'Create an account'), _View.reset => t('تغيير كلمة السر', 'Reset your password') };
    Widget link(String l, VoidCallback go) => TextButton(onPressed: go, child: Text(l));
    void view(_View v) => setState(() { _view = v; _bad = _good = null; });
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: ListView(padding: EdgeInsets.zero, children: [
          Container(
            decoration: const BoxDecoration(gradient: headerGradient, borderRadius: BorderRadius.vertical(bottom: Radius.circular(32))), padding: EdgeInsets.fromLTRB(24, MediaQuery.paddingOf(context).top + 28, 24, 32),
            child: Column(children: [
              const Mark(size: 72), const SizedBox(height: 14), Text(t('رد براتشو', 'Bratsho Reply'), style: context.text.headlineMedium!.copyWith(color: Colors.white)),
              Text(t('ردود تلقائية على تعليقات فيسبوك وانستغرام', 'Automatic replies to Facebook and Instagram comments'), textAlign: TextAlign.center, style: context.text.bodyMedium!.copyWith(color: const Color(0xFFDAE6FF))),
            ]),
          ),
          Center(child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: Padding(padding: const EdgeInsets.all(20), child: AutofillGroup(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Padding(padding: const EdgeInsets.only(bottom: 16, top: 4), child: Text(title, style: context.text.headlineSmall)),
            if (_bad != null) Notice(_bad!, tone: Tone.bad), if (_good != null) Notice(_good!, tone: Tone.ok),
            TextBox(t('البريد الإلكتروني', 'Email'), _email, (v) => _email = v, ltr: true, keyboard: TextInputType.emailAddress, autofill: const [AutofillHints.email], onDone: _view == _View.reset ? _submit : null),
            if (_view != _View.reset) TextBox(key: ValueKey(_view), t('كلمة السر', 'Password'), _pass, (v) => _pass = v, ltr: true, secret: true, autofill: [_view == _View.signUp ? AutofillHints.newPassword : AutofillHints.password], hint: _view == _View.signUp ? t('8 أحرف على الأقل.', 'At least 8 characters.') : null, onDone: _submit),
            FilledButton(onPressed: _busy ? null : _submit, child: _busy ? const SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.4)) : Text(_view == _View.reset ? t('أرسل رسالة التغيير', 'Send reset message') : title)),
            const SizedBox(height: 10),
            Wrap(alignment: WrapAlignment.center, children: [
              if (_view != _View.signIn) link(t('لدي حساب', 'I have an account'), () => view(_View.signIn)), if (_view != _View.signUp) link(t('إنشاء حساب', 'Create an account'), () => view(_View.signUp)), if (_view != _View.reset) link(t('نسيت كلمة السر', 'Forgot password'), () => view(_View.reset)),
            ]),
            Wrap(alignment: WrapAlignment.center, children: [link(isArabic ? 'English' : 'العربية', () => ref.read(appProvider.notifier).setLang(isArabic ? 'en' : 'ar')), link(t('الخصوصية', 'Privacy'), () => context.push('/legal/privacy')), link(t('الشروط', 'Terms'), () => context.push('/legal/terms'))]),
          ]))))),
        ]),
      ),
    );
  }
}
