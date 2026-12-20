import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, type LucideIcon } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({ icon: Icon = Inbox, title, body, action }: {
  icon?: LucideIcon; title: string; body?: string; action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-border px-6 py-10 text-center">
      <Icon className="h-8 w-8 text-muted" aria-hidden />
      <p className="mt-3 font-display text-lg font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', body, onRetry }: {
  title?: string; body?: string; onRetry?: () => void;
}) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-card border border-danger/40 bg-danger/5 px-6 py-10 text-center">
      <AlertTriangle className="h-8 w-8 text-danger" aria-hidden />
      <p className="mt-3 font-display text-lg font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {onRetry && <Button className="mt-4" variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

/** Marks screens whose data is not connected yet. Removed phase by phase. */
export function PhaseNotice({ phase, children }: { phase: number; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
      <span className="font-semibold text-warning">Not connected yet.</span>{' '}
      <span className="text-muted">This screen is a layout preview. Live data arrives in Phase {phase}. {children}</span>
    </div>
  );
}
