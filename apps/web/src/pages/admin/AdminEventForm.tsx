import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DEFAULT_MAPS, GAME_MODES, tournamentInputSchema } from '@void/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import { fromLocalInput, toLocalInput } from '@/lib/format';
import { extOf, uploadImage } from '@/lib/upload';
import type { EventItem } from '@/lib/types';

interface Form {
  name: string; description: string; mode: string; registrationOpensAt: string; registrationClosesAt: string;
  startsAt: string; maxParticipants: string; matchCount: string; maps: string[]; bannerURL: string | null;
}
const empty: Form = {
  name: '', description: '', mode: 'squad', registrationOpensAt: '', registrationClosesAt: '', startsAt: '',
  maxParticipants: '12', matchCount: '6', maps: ['Bermuda'], bannerURL: null,
};

export default function AdminEventForm({ kind }: { kind: 'tournament' | 'scrim' }) {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const plural = kind === 'tournament' ? 'tournaments' : 'scrims';
  const [f, setF] = useState<Form>(empty);
  const [loading, setLoading] = useState(!!id);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerPath, setBannerPath] = useState<string | null | undefined>(undefined);
  const [customMap, setCustomMap] = useState('');

  useEffect(() => {
    if (!id) return;
    api<EventItem>(`/tournaments/${id}`).then((e) => setF({
      name: e.name, description: e.description, mode: e.mode, registrationOpensAt: toLocalInput(e.registrationOpensAt),
      registrationClosesAt: toLocalInput(e.registrationClosesAt), startsAt: toLocalInput(e.startsAt),
      maxParticipants: String(e.maxParticipants), matchCount: String(e.matchCount), maps: e.maps, bannerURL: e.bannerURL,
    })).catch((x: Error) => toast.error(x.message)).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const toggleMap = (m: string) => setF((s) => ({ ...s, maps: s.maps.includes(m) ? s.maps.filter((x) => x !== m) : [...s.maps, m] }));
  const mapOptions = Array.from(new Set([...DEFAULT_MAPS, ...f.maps]));

  async function onBanner(file?: File) {
    if (!file) return;
    try {
      const path = `banners/${Date.now()}.${extOf(file)}`;
      const url = await uploadImage(path, file, 3 * 1024 * 1024);
      setBannerPath(path); setF((s) => ({ ...s, bannerURL: url }));
    } catch (x) { toast.error((x as Error).message); }
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!f.registrationOpensAt || !f.registrationClosesAt || !f.startsAt) { setErrors({ startsAt: 'Fill in all three dates.' }); return; }
    const payload = {
      kind, name: f.name, description: f.description, mode: f.mode,
      registrationOpensAt: fromLocalInput(f.registrationOpensAt), registrationClosesAt: fromLocalInput(f.registrationClosesAt), startsAt: fromLocalInput(f.startsAt),
      maxParticipants: Number(f.maxParticipants), matchCount: Number(f.matchCount), maps: f.maps,
      ...(bannerPath !== undefined ? { bannerPath } : {}),
    };
    const r = tournamentInputSchema.safeParse(payload);
    if (!r.success) {
      const m: Record<string, string> = {};
      r.error.issues.forEach((i) => { m[String(i.path[0])] ??= i.message; });
      setErrors(m); return;
    }
    setErrors({}); setBusy(true);
    try {
      if (id) await api(`/admin/tournaments/${id}`, { method: 'PATCH', body: payload });
      else await api('/admin/tournaments', { method: 'POST', body: payload });
      toast.success(id ? 'Saved' : 'Created as a draft. Open registration when ready.');
      nav(`/admin/${plural}`);
    } catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
  }

  if (loading) return <CardSkeleton />;
  return (
    <div>
      <PageHeader title={`${id ? 'Edit' : 'New'} ${kind}`} crumbs={[{ label: 'Admin', to: '/admin' }, { label: plural === 'tournaments' ? 'Tournaments' : 'Scrims', to: `/admin/${plural}` }, { label: id ? 'Edit' : 'New' }]} />
      <form onSubmit={submit} noValidate className="max-w-2xl space-y-4">
        <Card><CardBody className="space-y-4">
          <Input label="Name" value={f.name} onChange={set('name')} error={errors.name} />
          <Textarea label="Description" value={f.description} onChange={set('description')} error={errors.description} />
          <Select label="Game mode" value={f.mode} onChange={set('mode')}>{GAME_MODES.map((m) => <option key={m} value={m}>{m[0]!.toUpperCase() + m.slice(1)}</option>)}</Select>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Maximum participants" type="number" min={2} value={f.maxParticipants} onChange={set('maxParticipants')} error={errors.maxParticipants} hint="Teams for duo and squad, players for solo." />
            <Input label="Number of matches" type="number" min={1} value={f.matchCount} onChange={set('matchCount')} error={errors.matchCount} />
          </div>
        </CardBody></Card>
        <Card><CardBody className="space-y-4">
          <Input label="Registration opens" type="datetime-local" value={f.registrationOpensAt} onChange={set('registrationOpensAt')} error={errors.registrationOpensAt} />
          <Input label="Registration closes" type="datetime-local" value={f.registrationClosesAt} onChange={set('registrationClosesAt')} error={errors.registrationClosesAt} />
          <Input label="Event starts" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} error={errors.startsAt} />
        </CardBody></Card>
        <Card><CardBody className="space-y-3">
          <fieldset><legend className="mb-2 text-sm font-medium">Maps</legend>
            <div className="flex flex-wrap gap-2">
              {mapOptions.map((m) => (
                <label key={m} className="flex items-center gap-2 rounded-ctl border border-border px-3 py-2 text-sm">
                  <input type="checkbox" checked={f.maps.includes(m)} onChange={() => toggleMap(m)} />{m}</label>))}
            </div>
            {errors.maps && <p className="mt-1 text-xs text-danger">{errors.maps}</p>}
          </fieldset>
          <div className="flex items-end gap-2">
            <div className="flex-1"><Input label="Add another map" value={customMap} onChange={(e) => setCustomMap(e.target.value)} /></div>
            <Button type="button" variant="secondary" onClick={() => { const m = customMap.trim(); if (m.length >= 2) { toggleMap(m); setCustomMap(''); } }}>Add</Button>
          </div>
        </CardBody></Card>
        <Card><CardBody className="space-y-3">
          <p className="text-sm font-medium">Banner</p>
          {f.bannerURL && <img src={f.bannerURL} alt="" className="max-h-40 rounded-card object-cover" />}
          <input type="file" accept="image/*" onChange={(e) => void onBanner(e.target.files?.[0])} className="text-sm" />
          <p className="text-xs text-muted">Wide image, up to 3 MB.</p>
        </CardBody></Card>
        <div className="flex gap-2"><Button type="submit" loading={busy}>{id ? 'Save changes' : 'Create'}</Button><Button type="button" variant="secondary" onClick={() => nav(`/admin/${plural}`)}>Cancel</Button></div>
      </form>
    </div>
  );
}
