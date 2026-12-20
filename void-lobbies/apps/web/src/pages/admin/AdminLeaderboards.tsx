import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';

export default function AdminLeaderboards() {
  const toast = useToast();
  const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  async function rebuild() {
    setBusy(true);
    try { const r = await api<{ matches: number; rows: number }>('/admin/leaderboards/rebuild', { method: 'POST' }); toast.success(`Rebuilt ${r.rows} rows from ${r.matches} published matches`); }
    catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <div>
      <PageHeader title="Leaderboards" description="Rankings update automatically when results are published or corrected." />
      <div className="max-w-2xl space-y-4">
        <Card><CardHeader title="How rankings work" /><CardBody className="space-y-2 text-sm text-muted">
          <p>Weekly rankings run Monday to Sunday and monthly rankings follow calendar months, both in the Asia/Kolkata time zone, based on each match's start time.</p>
          <p>Ties are broken by wins, then total kills, then average placement. A player's points are their own kills plus their team's placement and bonus points.</p>
          <p>Only published results count. A correction changes rankings by the difference only, so nothing is counted twice.</p>
          <p><Link to="/rankings" className="text-accent">Open public rankings</Link></p>
        </CardBody></Card>
        <Card><CardHeader title="Recalculate" /><CardBody className="space-y-3">
          <p className="text-sm text-muted">Rebuilds every ranking, standing and player stat from published results. Use it only if numbers look wrong, and not while results are being published.</p>
          <Button variant="secondary" loading={busy} onClick={() => setConfirm(true)}>Recalculate from published results</Button>
        </CardBody></Card>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => void rebuild()} title="Recalculate all rankings?" body="This replaces stored rankings with values computed from published results. It can take a moment." confirmLabel="Recalculate" />
    </div>
  );
}
