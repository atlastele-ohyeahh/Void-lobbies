import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { announcementInputSchema } from '@void/shared';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Dialog, ConfirmDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';

interface Ann { id: string; title: string; body: string; type: string; status: string }
const TYPES = ['tournament', 'registration', 'schedule', 'match', 'result'];

export default function AdminAnnouncements() {
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api<Ann[]>('/admin/announcements'), []);
  const [edit, setEdit] = useState<null | { id?: string; title: string; body: string; type: string }>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<null | { id: string; act: 'publish' | 'archive'; title: string }>(null);

  async function save(ev: FormEvent) {
    ev.preventDefault(); if (!edit) return;
    const r = announcementInputSchema.safeParse({ title: edit.title, body: edit.body, type: edit.type });
    if (!r.success) { const m: Record<string, string> = {}; r.error.issues.forEach((i) => { m[String(i.path[0])] ??= i.message; }); setErrors(m); return; }
    try { if (edit.id) await api(`/admin/announcements/${edit.id}`, { method: 'PATCH', body: r.data }); else await api('/admin/announcements', { method: 'POST', body: r.data });
      toast.success('Saved as draft. Publish it when ready.'); setEdit(null); reload(); } catch (x) { setErrors({ title: (x as Error).message }); }
  }
  async function act() { if (!confirm) return; try { await api(`/admin/announcements/${confirm.id}/${confirm.act}`, { method: 'POST' }); toast.success(confirm.act === 'publish' ? 'Published' : 'Archived'); reload(); } catch (x) { toast.error((x as Error).message); } }

  return (
    <div>
      <PageHeader title="Announcements" description="Write, publish and archive announcements players see on their home screen."
        actions={<Button onClick={() => { setErrors({}); setEdit({ title: '', body: '', type: 'tournament' }); }}><Plus className="h-4 w-4" />New</Button>} />
      {loading ? <CardSkeleton /> : error ? <ErrorState body={error.message} onRetry={reload} /> : !data?.length ? <EmptyState title="No announcements yet" />
        : <div className="space-y-3">{data.map((a) => (<Card key={a.id}><CardBody className="space-y-2">
            <div className="flex items-center gap-2"><p className="font-semibold">{a.title}</p><Badge tone={a.status === 'published' ? 'success' : 'neutral'}>{a.status}</Badge><Badge tone="accent">{a.type}</Badge></div>
            <p className="line-clamp-2 text-sm text-muted">{a.body}</p>
            <div className="flex gap-2">
              {a.status !== 'archived' && <Button size="sm" variant="ghost" onClick={() => { setErrors({}); setEdit({ id: a.id, title: a.title, body: a.body, type: a.type }); }}>Edit</Button>}
              {a.status === 'draft' && <Button size="sm" onClick={() => setConfirm({ id: a.id, act: 'publish', title: a.title })}>Publish</Button>}
              {a.status !== 'archived' && <Button size="sm" variant="secondary" onClick={() => setConfirm({ id: a.id, act: 'archive', title: a.title })}>Archive</Button>}
            </div></CardBody></Card>))}</div>}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit announcement' : 'New announcement'}>
        {edit && <form onSubmit={save} noValidate className="space-y-3">
          <Input label="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} error={errors.title} />
          <Select label="Type" value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
          <Textarea label="Message" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} error={errors.body} />
          <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit">Save draft</Button></div>
        </form>}
      </Dialog>
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => void act()} title={`${confirm?.act === 'publish' ? 'Publish' : 'Archive'} "${confirm?.title ?? ''}"?`}
        body={confirm?.act === 'publish' ? 'It becomes visible to every player.' : 'It is hidden from players.'} confirmLabel={confirm?.act === 'publish' ? 'Publish' : 'Archive'} />
    </div>
  );
}
