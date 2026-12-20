import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/app/AuthProvider';
import { authMessage } from '@/lib/authErrors';

type Mode = 'login' | 'register' | 'forgot';
const copy: Record<Mode, { title: string; cta: string }> = {
  login: { title: 'Sign in', cta: 'Sign in' },
  register: { title: 'Create your account', cta: 'Create account' },
  forgot: { title: 'Reset your password', cta: 'Send reset link' },
};
type Errors = Partial<Record<'displayName' | 'ffUid' | 'email' | 'password', string>>;

function validate(mode: Mode, v: Record<string, string>): Errors {
  const e: Errors = {};
  if (mode === 'register') {
    if (v.displayName!.trim().length < 2 || v.displayName!.trim().length > 24) e.displayName = 'Use 2 to 24 characters.';
    if (!/^\d{6,14}$/.test(v.ffUid!.trim())) e.ffUid = 'Enter your Free Fire UID: 6 to 14 digits.';
  }
  if (!/^\S+@\S+\.\S+$/.test(v.email!.trim())) e.email = 'Enter a valid email address.';
  if (mode !== 'forgot') {
    if (mode === 'register' && v.password!.length < 8) e.password = 'Use at least 8 characters.';
    if (mode === 'login' && !v.password) e.password = 'Enter your password.';
  }
  return e;
}

export default function Auth({ mode }: { mode: Mode }) {
  const c = copy[mode];
  const { signIn, signUp, resetPassword, configured } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    const v = Object.fromEntries(['displayName', 'ffUid', 'email', 'password'].map((k) => [k, String(fd.get(k) ?? '')]));
    const errs = validate(mode, v);
    setErrors(errs); setFormError('');
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      if (mode === 'login') await signIn(v.email!.trim(), v.password!);
      if (mode === 'register') await signUp({ email: v.email!.trim(), password: v.password!, displayName: v.displayName!.trim(), ffUid: v.ffUid!.trim() });
      if (mode === 'forgot') {
        await resetPassword(v.email!.trim()).catch(() => undefined); // same message either way: do not reveal which emails exist
        toast.success('If that email has an account, a reset link is on its way.');
        nav('/login'); return;
      }
      toast.success(mode === 'login' ? 'Signed in' : 'Account created');
      nav((loc.state as { from?: string } | null)?.from ?? '/', { replace: true });
    } catch (e) { setFormError(authMessage(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{c.title}</h1>
      {!configured && (
        <div role="status" className="rounded-card border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-muted">
          <span className="font-semibold text-warning">Firebase is not configured here.</span> This build has no Firebase keys, so sign-in is off. Add the <code>VITE_FIREBASE_*</code> variables (see <code>docs/SETUP_PHASE3.md</code>).
        </div>
      )}
      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        {mode === 'register' && <Input name="displayName" label="Display name" autoComplete="nickname" error={errors.displayName} disabled={!configured} />}
        {mode === 'register' && <Input name="ffUid" label="Free Fire UID" inputMode="numeric" error={errors.ffUid} hint="Digits only. One UID per account." disabled={!configured} />}
        <Input name="email" label="Email" type="email" autoComplete="email" error={errors.email} disabled={!configured} />
        {mode !== 'forgot' && <Input name="password" label="Password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} error={errors.password} disabled={!configured} />}
        {formError && <p role="alert" className="text-sm text-danger">{formError}</p>}
        <Button className="w-full" type="submit" loading={busy} disabled={!configured}>{c.cta}</Button>
      </form>
      <p className="text-center text-sm text-muted">
        {mode === 'login' && (<><Link className="text-accent" to="/forgot-password">Forgot password?</Link> or <Link className="text-accent" to="/register">create an account</Link></>)}
        {mode !== 'login' && <Link className="text-accent" to="/login">Back to sign in</Link>}
      </p>
    </div>
  );
}
