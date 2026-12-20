import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader, StatCard } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Field';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { CopyField } from '@/components/ui/CopyField';
import { useToast } from '@/components/ui/Toast';

/** Dev-only page to eyeball every component in every theme. Sample values here are placeholders. */
export default function Gallery() {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <div className="space-y-6">
      <PageHeader title="Component gallery" description="Switch themes in Settings and check each component. Sample values are placeholders for layout only." />
      <Card><CardHeader title="Buttons" /><CardBody className="flex flex-wrap gap-3">
        <Button>Primary</Button><Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button><Button variant="danger" onClick={() => setOpen(true)}>Danger</Button>
        <Button loading>Loading</Button><Button disabled>Disabled</Button>
      </CardBody></Card>
      <Card><CardHeader title="Badges" /><CardBody className="flex flex-wrap gap-2">
        <Badge>Neutral</Badge><Badge tone="accent">Open</Badge><Badge tone="success">Approved</Badge>
        <Badge tone="warning">Pending</Badge><Badge tone="danger">Rejected</Badge>
      </CardBody></Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Matches" value="24" hint="sample" /><StatCard label="Kills" value="131" hint="sample" />
        <StatCard label="Points" value="402" hint="sample" /><StatCard label="Booyahs" value="3" hint="sample" />
      </div>
      <Card><CardHeader title="Form" /><CardBody className="grid gap-4 sm:grid-cols-2">
        <Input label="Display name" placeholder="Your in-game name" />
        <Input label="Free Fire UID" error="UID must be digits only" defaultValue="12ab" />
      </CardBody></Card>
      <Card><CardHeader title="Room credentials (layout only)" /><CardBody className="grid gap-3 sm:grid-cols-2">
        <CopyField label="Room ID" value="0000000" /><CopyField label="Room password" value="sample" />
      </CardBody></Card>
      <div className="grid gap-4 md:grid-cols-2"><CardSkeleton /><EmptyState title="Empty state" body="Explains what to do next." /></div>
      <ErrorState body="The server did not respond." onRetry={() => toast.info('Retrying')} />
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => toast.success('Saved')}>Success toast</Button>
        <Button variant="secondary" onClick={() => toast.error('Could not save')}>Error toast</Button>
      </div>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} onConfirm={() => toast.success('Done')}
        title="Delete tournament?" body="This cannot be undone. Archive it instead to keep the history." confirmLabel="Delete" danger />
    </div>
  );
}
