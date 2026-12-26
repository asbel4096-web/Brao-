/// The web app this app opens. Change it at build time with --dart-define=WEB_HOST=…
const webHost = String.fromEnvironment('WEB_HOST', defaultValue: 'bratsho-auto-reply-staging.vercel.app');
final home = Uri.https(webHost, '/dashboard');

/// Meta's own sign-in pages, and Vercel's while the trial version is protected by it.
const _trusted = ['facebook.com', 'instagram.com', 'vercel.com'];

/// Everything else opens in the phone's browser.
bool staysInside(Uri url) {
  if (url.scheme != 'https') return false;
  final host = url.host.toLowerCase();
  return host == webHost || _trusted.any((t) => host == t || host.endsWith('.$t'));
}

bool opensOutside(Uri url) => const {'https', 'http', 'tel', 'mailto'}.contains(url.scheme);
