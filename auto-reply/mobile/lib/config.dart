/// Set at build time, for example --dart-define=API_BASE=https://reply.example.com
const apiBase = String.fromEnvironment('API_BASE', defaultValue: 'https://bratsho-auto-reply-staging.vercel.app');

/// Only a local test points these at the Firebase emulator.
const authBase = String.fromEnvironment('AUTH_BASE', defaultValue: 'https://identitytoolkit.googleapis.com');
const tokenBase = String.fromEnvironment('TOKEN_BASE', defaultValue: 'https://securetoken.googleapis.com');

/// The address Meta's window returns to. The server has the same value.
const callbackScheme = 'com.bratsho.autoreply';
