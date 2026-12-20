import { useMemo, useState } from 'react';
import { computeResults, type RegInfo, type ScoringConfig } from '@void/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { EventPicker } from '@/components/ui/EventPicker';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import type { MatchItem } from '@/lib/types';

interface Form { status: string; version: number; scoring: ScoringConfig; registrations: RegInfo[]; entries: { registrationId: string; placement: number; players: { uid: string; kills: number }[] }[] }
type Rows = Record<string, { placement: string; kills: Record<string, string> }>;

function Editor({ matchId, onChanged }: { matchId: string; onChanged: () => void }) {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api<Form>(`/admin/matches/${matchId}/results`), [matchId]);
  const [rows, setRows] = useState<Rows | null>(null);
  const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'publish' | 'correct' | null>(null);

  const initial = useMemo<Rows | null>(() => {
    if (!data) return null;
    const r: Rows = {};
    data.registrations.forEach((g) => { const e = data.entries.find((x) => x.registrationId === g.registrationId);
      r[g.registrationId] = { placement: e ? String(e.placement) : '', kills: Object.fromEntries(g.players.map((p) => [p.uid, String(e?.players.find((x) => x.uid === p.uid)?.kills ?? 0)])) }; });
    return r;
  }, [data]);
  const cur = rows ?? initial;

  const inputs = useMemo(() => (!cur || !data ? [] : data.registrations.filter((g) => cur[g.registrationId]?.placement).map((g) => ({
    registrationId: g.registrationId, placement: Number(cur[g.registrationId]!.placement),
    players: g.players.map((p) => ({ uid: p.uid, kills: Number(cur[g.registrationId]!.kills[p.uid] || 0) })),
  }))), [cur, data]);

  const preview = useMemo(() => {
    if (!data || inputs.length === 0) return { error: '' as string, result: null as ReturnType<typeof computeResults> | null };
    try { return { error: '', result: computeResults(inputs, new Map(data.registrations.map((g) => [g.registrationId, g])), data.scoring) }; }
    catch (e) { return { error: (e as Error).message, result: null }; }
  }, [inputs, data]);

  if (loading) return <CardSkeleton />;
  if (error || !data || !cur) return <ErrorState body={error?.message} onRetry={reload} />;
  if (data.registrations.length === 0) return <EmptyState title="No approved registrations" body="Approve registrations for this event first." />;
  const published = data.status === 'published';
  const set = (id: string, patch: Partial<Rows[string]>) => setRows({ ...cur, [id]: { ...cur[id]!, ...patch } });

  async function run(kind: 'save' | 'publish' | 'correct') {
    setBusy(true);
    try {
      if (kind === 'save') { await api(`/admin/matches/${matchId}/results`, { method: 'PUT', body: { entries: inputs } }); toast.success('Draft saved'); }
      if (kind === 'publish') { await api(`/admin/matches/${matchId}/results/publish`, { method: 'POST' }); toast.success('Published. Leaderboards updated.'); }
      if (kind === 'correct') { await api(`/admin/matches/${matchId}/results/correct`, { method: 'POST', body: { entries: inputs, reason } }); toast.success('Correction applied'); setReason(''); }
      setRows(null); reload(); onChanged();
    } catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
  }
  const byReg = (a: { registrationId: string }, b: { registrationId: string }) => a.registrationId.localeCompare(b.registrationId);
  const dirty = JSON.stringify([...inputs].sort(byReg)) !== JSON.stringify(data.entries.map((e) => ({ registrationId: e.registrationId, placement: e.placement, players: e.players })).sort(byReg));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2"><Badge tone={published ? 'success' : data.status === 'draft' ? 'warning' : 'neutral'}>{published ? `Published v${data.version}` : data.status === 'draft' ? 'Draft' : 'No results yet'}</Badge></div>
      <Card><CardHeader title="Enter results" /><CardBody className="space-y-3">
        {data.registrations.map((g) => (
          <div key={g.registrationId} className="rounded-ctl border border-border p-3">
            <div className="mb-2 flex items-center justify-between gap-3"><p className="font-medium">{g.teamName}</p>
              <div className="w-24"><Input label="" aria-label={`${g.teamName} placement`} placeholder="Place" type="number" min={1} value={cur[g.registrationId]!.placement} onChange={(e) => set(g.registrationId, { placement: e.target.value })} /></div></div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{g.players.map((p) => (
              <Input key={p.uid} label={p.name} type="number" min={0} max={60} value={cur[g.registrationId]!.kills[p.uid] ?? '0'} onChange={(e) => set(g.registrationId, { kills: { ...cur[g.registrationId]!.kills, [p.uid]: e.target.value } })} />))}</div>
          </div>))}
        <p className="text-xs text-muted">Leave placement empty for teams that did not play. Team kills and points are calculated by the server.</p>
      </CardBody></Card>

      <Card><CardHeader title="Preview" /><CardBody>
        {preview.error ? <p role="alert" className="text-sm text-danger">{preview.error}</p>
          : !preview.result ? <p className="text-sm text-muted">Enter placements to see points.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[32rem] text-sm">
            <thead><tr className="text-left text-muted"><th className="py-1">#</th><th>Team</th><th className="text-right">Kills</th><th className="text-right">Kill pts</th><th className="text-right">Place pts</th><th className="text-right">Bonus</th><th className="text-right">Total</th></tr></thead>
            <tbody>{preview.result.entries.map((e) => (<tr key={e.registrationId} className="border-t border-border"><td className="py-1.5">{e.placement}</td><td>{e.teamName}</td><td className="text-right tabular-nums">{e.teamKills}</td><td className="text-right tabular-nums">{e.killPoints}</td><td className="text-right tabular-nums">{e.placementPoints}</td><td className="text-right tabular-nums">{e.bonusPoints}</td><td className="text-right font-semibold tabular-nums">{e.totalPoints}</td></tr>))}</tbody></table>
            <p className="mt-3 text-sm">{preview.result.mvp ? <>MVP: <span className="font-semibold">{preview.result.mvp.name}</span> ({preview.result.mvp.kills} kills, {preview.result.mvp.teamName})</> : 'No MVP (nobody has kills).'}</p></div>)}
      </CardBody></Card>

      {published ? (
        <Card><CardBody className="space-y-3"><Textarea label="Reason for correction" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button disabled={!!preview.error || !preview.result || reason.trim().length < 5 || !dirty} loading={busy} onClick={() => setConfirm('correct')}>Correct results</Button>
          <p className="text-xs text-muted">Leaderboards change by the difference only. The before and after values are kept in the history.</p></CardBody></Card>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!!preview.error || !preview.result} loading={busy} onClick={() => void run('save')}>Save draft</Button>
          <Button disabled={data.status !== 'draft' || dirty} loading={busy} onClick={() => setConfirm('publish')}>Publish results</Button>
          {data.status === 'draft' && dirty && <p className="self-center text-xs text-muted">Save your changes before publishing.</p>}
        </div>)}
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => confirm && void run(confirm)}
        title={confirm === 'publish' ? 'Publish these results?' : 'Apply this correction?'}
        body={confirm === 'publish' ? 'Players see the results and weekly, monthly and overall rankings update.' : 'Published points and rankings change. The old values are recorded in the history.'}
        confirmLabel={confirm === 'publish' ? 'Publish' : 'Apply correction'} />
    </div>
  );
}

export default function AdminResults() {
  const [eventId, setEventId] = useState(''); const [matchId, setMatchId] = useState('');
  const { data, reload } = useAsync(() => (eventId ? api<MatchItem[]>(`/admin/matches?tournamentId=${eventId}`) : Promise.resolve([])), [eventId]);
  return (
    <div>
      <PageHeader title="Results" description="Enter placement and kills. Points are calculated on the server from the event's scoring rules." />
      <div className="mb-4 grid max-w-2xl gap-3 sm:grid-cols-2">
        <EventPicker value={eventId} onChange={(id) => { setEventId(id); setMatchId(''); }} />
        <Select label="Match" value={matchId} onChange={(e) => setMatchId(e.target.value)}>
          <option value="">Choose…</option>
          {(data ?? []).filter((m) => m.status !== 'cancelled').map((m) => <option key={m.id} value={m.id}>{m.name} ({m.map}){m.resultsStatus === 'published' ? ' ✓' : ''}</option>)}
        </Select>
      </div>
      {matchId ? <Editor key={matchId} matchId={matchId} onChanged={reload} /> : <EmptyState title="Pick a match" />}
    </div>
  );
}
