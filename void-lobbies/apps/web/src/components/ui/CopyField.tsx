import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from './Button';
import { useToast } from './Toast';

/** One value, one copy button. Used for Room ID and Room password (two separate instances). */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      toast.success(`${label} copied`);
      window.setTimeout(() => setDone(false), 1500);
    } catch {
      toast.error('Copy failed. Select the text and copy it manually.');
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-ctl border border-border bg-surface-2 px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="truncate font-mono text-lg">{value}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={copy} aria-label={`Copy ${label}`}>
        {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {done ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}
