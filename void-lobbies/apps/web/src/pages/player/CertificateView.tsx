import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { BrandMark } from '@/components/layout/Brand';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { certKind, type Cert } from './Simple';

/** Rendered certificate. "Print / save as PDF" uses the browser, so there is no server-side PDF dependency. */
export default function CertificateView() {
  const { id = '' } = useParams();
  const { data, error, loading, reload } = useAsync(() => api<Cert>(`/certificates/${id}`), [id]);
  if (loading) return <CardSkeleton />;
  if (error || !data) return <ErrorState title="Certificate not found" body={error?.message} onRetry={reload} />;
  return (
    <div className="space-y-4">
      <style>{`@media print { body * { visibility: hidden } #certificate, #certificate * { visibility: visible } #certificate { position: fixed; inset: 0; margin: 0 } }`}</style>
      <div className="flex justify-end print:hidden"><Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" />Print / save as PDF</Button></div>
      <div id="certificate" className="mx-auto flex aspect-[1.414/1] max-w-3xl flex-col items-center justify-center rounded-card border-2 border-accent bg-surface p-8 text-center">
        <BrandMark className="h-12 w-12" />
        <p className="mt-3 font-display text-sm tracking-widest text-muted">VOID LOBBIES</p>
        <p className="mt-6 text-sm text-muted">Certificate of achievement</p>
        <p className="mt-2 font-display text-3xl font-bold sm:text-5xl">{data.playerName}</p>
        <p className="mt-4 text-lg">{certKind(data.kind)}</p>
        <p className="mt-1 text-muted">{data.tournamentName}</p>
        <p className="mt-6 text-xs text-muted">Issued {fmtDateTime(data.issuedAt)}</p>
      </div>
    </div>
  );
}
