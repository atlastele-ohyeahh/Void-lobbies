import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { calculateScore, scoringConfigSchema, type ScoringConfig } from '@void/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { EventPicker } from '@/components/ui/EventPicker';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';

type Rule = ScoringConfig['tieBreakers'][number];
const RULE_LABEL: Record<Rule, string> = { totalPoints: 'Total points', wins: 'Booyahs (wins)', kills: 'Total kills', avgPlacement: 'Average placement (lower is better)' };
const ALL_RULES = Object.keys(RULE_LABEL) as Rule[];

export default function AdminScoring() {
  const toast = useToast();
  const [eventId, setEventId] = useState('');
  const [loading, setLoading] = useState(false); const [error, setError] = useState<string | null>(null);
  const [kill, setKill] = useState('1'); const [booyah, setBooyah] = useState('0');
  const [table, setTable] = useState<{ place: string; pts: string }[]>([]);
  const [bonuses, setBonuses] = useState<{ key: string; label: string; points: string }[]>([]);
  const [rules, setRules] = useState<Rule[]>(ALL_RULES);
  const [errs, setErrs] = useState<string>(''); const [busy, setBusy] = useState(false);
  const [pv, setPv] = useState({ place: '1', kills: '5' });

  useEffect(() => {
    if (!eventId) return;
    setLoading(true); setError(null);
    api<ScoringConfig>(`/admin/tournaments/${eventId}/scoring`).then((c) => {
      setKill(String(c.killPoints)); setBooyah(String(c.booyahBonus));
      setTable(Object.entries(c.placementPoints).sort((a, b) => Number(a[0]) - Number(b[0])).map(([p, v]) => ({ place: p, pts: String(v) })));
      setBonuses(c.bonuses.map((b) => ({ key: b.key, label: b.label, points: String(b.points) })));
      setRules(c.tieBreakers);
    }).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, [eventId]);

  function build() {
    return scoringConfigSchema.safeParse({
      killPoints: Number(kill), booyahBonus: Number(booyah),
      placementPoints: Object.fromEntries(table.filter((r) => r.place !== '').map((r) => [String(Number(r.place)), Number(r.pts)])),
      bonuses: bonuses.map((b) => ({ key: b.key.trim(), label: b.label.trim(), points: Number(b.points) })), tieBreakers: rules,
    });
  }
  const parsed = build();
  const preview = parsed.success && Number(pv.place) >= 1 && Number(pv.kills) >= 0 ? calculateScore({ placement: Number(pv.place), kills: Number(pv.kills) }, parsed.data) : null;

  async function save() {
    const r = build();
    if (!r.success) { setErrs(r.error.issues[0]?.message ?? 'Check the values'); return; }
    setErrs(''); setBusy(true);
    try { await api(`/admin/tournaments/${eventId}/scoring`, { method: 'PUT', body: r.data }); toast.success('Scoring saved'); }
    catch (x) { setErrs((x as Error).message); } finally { setBusy(false); }
  }
  const move = (i: number, d: number) => setRules((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j]!, n[i]!]; return n; });

  return (
    <div>
      <PageHeader title="Scoring" description="Total points = kill points + placement points + bonus points. Locked once results are published." />
      <div className="mb-4 max-w-md"><EventPicker value={eventId} onChange={setEventId} /></div>
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error} /> : eventId && (
        <div className="max-w-2xl space-y-4">
          <Card><CardHeader title="Points" /><CardBody className="grid gap-4 sm:grid-cols-2">
            <Input label="Points per kill" type="number" min={0} step="0.5" value={kill} onChange={(e) => setKill(e.target.value)} />
            <Input label="Booyah bonus (1st place)" type="number" min={0} value={booyah} onChange={(e) => setBooyah(e.target.value)} />
          </CardBody></Card>
          <Card><CardHeader title="Placement points" action={<Button size="sm" variant="secondary" onClick={() => setTable((t) => [...t, { place: String(t.length + 1), pts: '0' }])}><Plus className="h-4 w-4" />Row</Button>} />
            <CardBody className="space-y-2">{table.map((r, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="w-24"><Input label={i === 0 ? 'Place' : ''} aria-label="Place" type="number" min={1} value={r.place} onChange={(e) => setTable((t) => t.map((x, j) => j === i ? { ...x, place: e.target.value } : x))} /></div>
                <div className="flex-1"><Input label={i === 0 ? 'Points' : ''} aria-label="Points" type="number" min={0} value={r.pts} onChange={(e) => setTable((t) => t.map((x, j) => j === i ? { ...x, pts: e.target.value } : x))} /></div>
                <Button variant="ghost" aria-label="Remove row" onClick={() => setTable((t) => t.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>))}<p className="text-xs text-muted">Places not listed score 0 placement points.</p></CardBody></Card>
          <Card><CardHeader title="Extra bonuses (optional)" action={<Button size="sm" variant="secondary" onClick={() => setBonuses((b) => [...b, { key: `bonus${b.length + 1}`, label: '', points: '1' }])}><Plus className="h-4 w-4" />Bonus</Button>} />
            <CardBody className="space-y-2">{bonuses.length === 0 && <p className="text-sm text-muted">None.</p>}{bonuses.map((b, i) => (
              <div key={i} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
                <Input label="Label" value={b.label} onChange={(e) => setBonuses((s) => s.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                <Input label="Points" type="number" value={b.points} onChange={(e) => setBonuses((s) => s.map((x, j) => j === i ? { ...x, points: e.target.value } : x))} />
                <Button variant="ghost" aria-label="Remove bonus" onClick={() => setBonuses((s) => s.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>))}</CardBody></Card>
          <Card><CardHeader title="Tie-breakers, in order" /><CardBody className="space-y-2">{rules.map((r, i) => (
            <div key={r} className="flex items-center justify-between rounded-ctl border border-border px-3 py-2 text-sm">
              <span>{i + 1}. {RULE_LABEL[r]}</span>
              <span className="flex gap-1"><Button size="sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button size="sm" variant="ghost" aria-label="Move down" disabled={i === rules.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button></span>
            </div>))}</CardBody></Card>
          <Card><CardHeader title="Try it" /><CardBody className="flex flex-wrap items-end gap-3">
            <div className="w-28"><Input label="Placement" type="number" min={1} value={pv.place} onChange={(e) => setPv({ ...pv, place: e.target.value })} /></div>
            <div className="w-28"><Input label="Team kills" type="number" min={0} value={pv.kills} onChange={(e) => setPv({ ...pv, kills: e.target.value })} /></div>
            <p className="pb-3 text-sm">{preview ? <>Kill {preview.killPoints} + placement {preview.placementPoints} + bonus {preview.bonusPoints} = <span className="font-semibold">{preview.totalPoints}</span></> : <span className="text-muted">Fix the values above to preview.</span>}</p>
          </CardBody></Card>
          {errs && <p role="alert" className="text-sm text-danger">{errs}</p>}
          <Button onClick={() => void save()} loading={busy}>Save scoring</Button>
        </div>)}
    </div>
  );
}
