import { useRef, useState, type FormEvent } from 'react';
import { Camera, UserCircle2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader, StatCard } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/app/AuthProvider';
import { api } from '@/lib/api';
import { extOf, uploadImage } from '@/lib/upload';

export default function Profile() {
  const { profile, user, refreshProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(profile?.displayName ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const st = profile?.stats;

  async function save(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2 || n.length > 24) { setErr('Use 2 to 24 characters.'); return; }
    setErr(''); setBusy(true);
    try { await api('/users/me', { method: 'PATCH', body: { displayName: n } }); await refreshProfile(); toast.success('Profile saved'); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }

  async function onAvatar(f?: File) {
    if (!f || !user) return;
    setBusy(true);
    try {
      const path = `avatars/${user.uid}/${Date.now()}.${extOf(f)}`;
      await uploadImage(path, f);
      await api('/users/me/avatar', { method: 'PATCH', body: { path } });
      await refreshProfile(); toast.success('Photo updated');
    } catch (x) { toast.error((x as Error).message); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Profile" description="Your stats, match history and account details." />
      <Card><CardBody className="flex flex-wrap items-center gap-4">
        <div className="relative">
          {profile?.photoURL
            ? <img src={profile.photoURL} alt="" className="h-20 w-20 rounded-full object-cover" />
            : <UserCircle2 className="h-20 w-20 text-muted" aria-hidden />}
          <button onClick={() => fileRef.current?.click()} aria-label="Change photo" disabled={busy}
            className="absolute -bottom-1 -right-1 rounded-full border border-border bg-surface-2 p-2 hover:bg-surface"><Camera className="h-4 w-4" /></button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onAvatar(e.target.files?.[0])} />
        </div>
        <div>
          <p className="font-display text-xl font-semibold">{profile?.displayName ?? 'Player'}</p>
          <p className="text-sm text-muted">Free Fire UID <span className="font-mono">{profile?.ffUid ?? '–'}</span></p>
          <p className="text-sm text-muted">{user?.email}</p>
        </div>
        {profile && profile.role !== 'player' && <Badge tone="accent">{profile.role}</Badge>}
      </CardBody></Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Matches" value={st?.matches ?? 0} /><StatCard label="Kills" value={st?.kills ?? 0} />
        <StatCard label="Points" value={st?.points ?? 0} /><StatCard label="Booyahs" value={st?.wins ?? 0} />
        <StatCard label="MVP awards" value={st?.mvps ?? 0} /><StatCard label="Avg placement" value={st && st.matches ? (st.placementSum / st.matches).toFixed(1) : '–'} />
      </div>

      <Card><CardHeader title="Edit profile" /><CardBody>
        <form onSubmit={save} className="max-w-sm space-y-4" noValidate>
          <Input label="Display name" value={name} onChange={(e) => setName(e.target.value)} error={err} />
          <Input label="Free Fire UID" value={profile?.ffUid ?? ''} disabled hint="Your UID is linked to this account and can only be changed by an admin." />
          <Button type="submit" loading={busy}>Save changes</Button>
        </form>
      </CardBody></Card>
    </div>
  );
}
