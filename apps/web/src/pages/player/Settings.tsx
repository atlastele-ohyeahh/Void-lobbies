import { Check } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { useTheme } from '@/app/ThemeProvider';
import { THEMES } from '@/design/themes';
import { cn } from '@/lib/cn';

export default function Settings() {
  const { theme, setTheme, resolved } = useTheme();
  return (
    <div>
      <PageHeader title="Settings" />
      <Card>
        <CardHeader title="Theme" />
        <CardBody>
          <p className="mb-4 text-sm text-muted">
            Your choice is saved on this device{theme === 'system' ? ` (System is using ${resolved.replace('-', ' ')} right now)` : ''}.
          </p>
          <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {THEMES.map((t) => {
              const active = theme === t.id;
              return (
                <button key={t.id} role="radio" aria-checked={active} onClick={() => setTheme(t.id)}
                  className={cn('rounded-card border p-3 text-left transition-colors',
                    active ? 'border-accent bg-accent/10' : 'border-border hover:bg-surface-2')}>
                  <div className="mb-3 flex h-12 overflow-hidden rounded-ctl border border-border">
                    {t.swatch.map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{t.label}</span>
                    {active && <Check className="h-4 w-4 text-accent" aria-hidden />}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{t.description}</p>
                </button>
              );
            })}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
