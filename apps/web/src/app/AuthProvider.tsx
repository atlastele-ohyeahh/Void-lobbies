import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut as fbSignOut, type User,
} from 'firebase/auth';
import type { Role } from '@void/shared';
import { firebaseReady, getFirebaseAuth } from '@/lib/firebase';
import { api, ApiError } from '@/lib/api';

export interface Profile {
  uid: string; role: Role; displayName: string; ffUid: string; photoURL: string | null; teamId: string | null;
  stats?: { matches: number; kills: number; points: number; wins: number; mvps: number; placementSum: number };
}
interface AuthCtx {
  user: User | null;
  profile: Profile | null;
  role: Role | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (v: { email: string; password: string; displayName: string; ffUid: string }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}
const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(firebaseReady);

  const loadProfile = useCallback(async () => {
    try { setProfile(await api<Profile>('/auth/me')); }
    catch (e) { if (!(e instanceof ApiError && e.status === 404)) console.warn('profile load failed'); setProfile(null); }
  }, []);

  useEffect(() => {
    if (!firebaseReady) return;
    return onAuthStateChanged(getFirebaseAuth(), async (u) => {
      setUser(u);
      if (u) await loadProfile(); else setProfile(null);
      setLoading(false);
    });
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
  }, []);

  const signUp = useCallback(async (v: { email: string; password: string; displayName: string; ffUid: string }) => {
    const cred = await createUserWithEmailAndPassword(getFirebaseAuth(), v.email, v.password);
    try {
      await api('/auth/bootstrap', { method: 'POST', body: { displayName: v.displayName, ffUid: v.ffUid } });
    } catch (e) {
      // Do not leave a half-created account behind (for example a duplicate Free Fire UID).
      await cred.user.delete().catch(() => undefined);
      throw e;
    }
    await cred.user.getIdToken(true); // pick up the role claim
    await loadProfile();
  }, [loadProfile]);

  const signOut = useCallback(async () => { await fbSignOut(getFirebaseAuth()); setProfile(null); }, []);
  const resetPassword = useCallback(async (email: string) => { await sendPasswordResetEmail(getFirebaseAuth(), email); }, []);

  const value = useMemo<AuthCtx>(() => ({
    user, profile, role: profile?.role ?? (user ? 'player' : null), loading,
    configured: firebaseReady, refreshProfile: loadProfile, signIn, signUp, signOut, resetPassword,
  }), [user, profile, loading, loadProfile, signIn, signUp, signOut, resetPassword]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
