import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/States';
import { EventPicker } from '@/components/ui/EventPicker';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import type { EventItem } from '@/lib/types';

interface Reg { id: string; teamName: string | null; participants: { uid: string; name: string }[] }
interface Cert { id: string; uid: string; kind: string }
const KINDS = [['winner', 'Winner'], ['runnerup', 'Runner-up'], ['mvp', 'MVP'], ['participant', 'Participant']] as const;

export default function AdminCertificates() {
  const toast = useToast();
  const [eventId, setEventId] = useState(''); const [event, setEvent] = useState<EventItem>();
  const [uid, setUid] = useState(''); const [kind, setKind] = useState('participant'); const [busy, setBusy] = useState(false);
  const { data: regs } = useAsync(() => (eventId ? api<{ items: Reg[] }>(`/admin/registrations?tournamentId=${eventId}&status=approved`).then((r) => r.items) : Promise.resolve([])), [eventId]);
  const { data: issued, reload } = useAsync(() => (eventId ? api<Cert[]>(`/admin/certificates?tournamentId=${eventId}`) : Promise.resolve([])), [eventId]);
  const players = (regs ?? []).flatMap((r) => r.participants.map((p) => ({ ...p, team: r.teamName })));
  async function issue() {
    setBusy(true);
    try { await api('/admin/certificates', { method: 'POST', body: { tournamentId: eventId, uid, kind } }); toast.success('Certificate issued'); reload(); }
    catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <div>
      <PageHeader title="Certificates" description="Issue certificates after an event is completed. Players get a notification and can print or save theirs as PDF." />
      <div className="mb-4 max-w-md"><EventPicker value={eventId} onChange={(id, e) => { setEventId(id); setEvent(e); setUid(''); }} /></div>
      {event && event.status !== 'completed' ? <EmptyState title="Event not completed" body="Mark the event completed first." /> : eventId && (
        <Card className="max-w-xl"><CardHeader title="Issue a certificate" /><CardBody className="space-y-3">
          <Select label="Player" value={uid} onChange={(e) => setUid(e.target.value)}><option value="">Choose…</option>{players.map((p) => <option key={p.uid} value={p.uid}>{p.name}{p.team ? ` (${p.team})` : ''}</option>)}</Select>
          <Select label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
          <Button disabled={!uid} loading={busy} onClick={() => void issue()}>Issue</Button>
          {issued && issued.length > 0 && <p className="text-xs text-muted">{issued.length} issued for this event.</p>}
        </CardBody></Card>)}
    </div>
  );
}
