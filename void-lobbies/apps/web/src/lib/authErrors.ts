import { ApiError } from './api';

/** Plain-language messages. Firebase codes are never shown raw, and sign-in errors stay deliberately vague. */
export function authMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return 'Email or password is incorrect.';
    case 'auth/email-already-in-use': return 'An account with this email already exists. Try signing in.';
    case 'auth/weak-password': return 'Choose a password with at least 8 characters.';
    case 'auth/invalid-email': return 'Enter a valid email address.';
    case 'auth/too-many-requests': return 'Too many attempts. Wait a few minutes and try again.';
    case 'auth/network-request-failed': return 'Network problem. Check your connection and try again.';
    default: return 'Something went wrong. Please try again.';
  }
}
