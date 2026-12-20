import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/app/AuthProvider';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';

function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (<label className="relative mb-4 block max-w-md"><span className="sr-only">{label}</span>
    <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-muted" aria-hidden />
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} className="h-11 w-full rounded-ctl border border-border bg-surface pl-10 pr-3 text-sm placeholder:text-muted" /></label>);
}
function useDebounced(v: string, ms = 350) { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; }

interface U { uid: string; displayName: string; ffUid: string; email: string | null; role: string; banned: boolean }
export function AdminUsers() {
  const toast = useToast(); const { role, user } = useAuth();
  const [q, setQ] = useState(''); const dq = useDebounced(q.trim().toLowerCase());
  const { data, error, loading, reload } = useAsync(() => api<U[]>(`/admin/users?q=${encodeURIComponent(dq)}`), [dq]);
  const [act, setAct] = useState<null | { u: U; kind: 'ban' | 'unban' | 'promote' | 'demote' }>(null);
  async function run() {
    if (!act) return;
    try {
      if (act.kind === 'ban' || act.kind === 'unban') await api(`/admin/users/${act.u.uid}/ban`, { method: 'POST', body: { banned: act.kind === 'ban' } });
      else await api(`/admin/users/${act.u.uid}/role`, { method: 'POST', body: { role: act.kind === 'promote' ? 'admin' : 'player' } });
      toast.success('Done'); reload();
    } catch (x) { toast.error((x as Error).message); }
  }
  return (
    <div>
      <PageHeader title="Users" description="Search players by name. Only superadmins can change roles." />
      <SearchBox value={q} onChange={setQ} label="Search by display name" />
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.length ? <EmptyState title="No users found" />
        : <div className="space-y-2">{data.map((u) => (<Card key={u.uid}><CardBody className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><div className="flex items-center gap-2"><p className="font-medium">{u.displayName}</p>{u.role !== 'player' && <Badge tone="accent">{u.role}</Badge>}{u.banned && <Badge tone="danger">banned</Badge>}</div>
              <p className="text-xs text-muted">UID <span className="font-mono">{u.ffUid}</span>{u.email ? `, ${u.email}` : ''}</p></div>
            {u.uid !== user?.uid && u.role !== 'superadmin' && <div className="flex gap-2">
              {role === 'superadmin' && (u.role === 'admin' ? <Button size="sm" variant="secondary" onClick={() => setAct({ u, kind: 'demote' })}>Remove admin</Button> : <Button size="sm" variant="secondary" onClick={() => setAct({ u, kind: 'promote' })}>Make admin</Button>)}
              {u.role === 'player' && (u.banned ? <Button size="sm" variant="ghost" onClick={() => setAct({ u, kind: 'unban' })}>Unban</Button> : <Button size="sm" variant="ghost" onClick={() => setAct({ u, kind: 'ban' })}>Ban</Button>)}
            </div>}</CardBody></Card>))}</div>}
      <ConfirmDialog open={!!act} onClose={() => setAct(null)} onConfirm={() => void run()} title={act ? `${{ ban: 'Ban', unban: 'Unban', promote: 'Make admin', demote: 'Remove admin from' }[act.kind]} ${act.u.displayName}?` : ''}
        body={act?.kind === 'ban' ? 'They are signed out and cannot sign in or register for events.' : act?.kind === 'promote' ? 'They get full admin access after they sign in again.' : 'This takes effect at their next sign-in.'}
        confirmLabel="Confirm" danger={act?.kind === 'ban' || act?.kind === 'demote'} />
    </div>
  );
}

interface T { id: string; name: string; memberCount: number; locked: boolean }
export function AdminTeams() {
  const [q, setQ] = useState(''); const dq = useDebounced(q.trim().toLowerCase());
  const { data, error, loading, reload } = useAsync(() => api<T[]>(`/admin/teams?q=${encodeURIComponent(dq)}`), [dq]);
  return (
    <div>
      <PageHeader title="Teams" description="Search teams by name." />
      <SearchBox value={q} onChange={setQ} label="Search by team name" />
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.length ? <EmptyState title="No teams found" />
        : <div className="space-y-2">{data.map((t) => (<Card key={t.id}><CardBody className="flex items-center justify-between py-3"><p className="font-medium">{t.name}</p>
            <div className="flex items-center gap-2"><span className="text-sm text-muted">{t.memberCount} players</span>{t.locked && <Badge tone="warning">registered</Badge>}</div></CardBody></Card>))}</div>}
    </div>
  );
}
