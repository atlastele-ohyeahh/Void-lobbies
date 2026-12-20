import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string; error?: string; hint?: string;
}
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, className, id, ...rest }, ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className="space-y-1.5">
      <label htmlFor={fid} className="text-sm font-medium">{label}</label>
      <input
        ref={ref} id={fid} aria-invalid={!!error} aria-describedby={error || hint ? `${fid}-d` : undefined}
        className={cn(
          'h-11 w-full rounded-ctl border bg-surface px-3 text-sm placeholder:text-muted',
          error ? 'border-danger' : 'border-border', className,
        )}
        {...rest}
      />
      {(error || hint) && (
        <p id={`${fid}-d`} className={cn('text-xs', error ? 'text-danger' : 'text-muted')}>{error ?? hint}</p>
      )}
    </div>
  );
});

export function Textarea({ label, error, className, id, ...rest }: { label: string; error?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId(); const fid = id ?? auto;
  return (
    <div className="space-y-1.5">
      <label htmlFor={fid} className="text-sm font-medium">{label}</label>
      <textarea id={fid} aria-invalid={!!error} rows={4}
        className={cn('w-full rounded-ctl border bg-surface px-3 py-2 text-sm placeholder:text-muted', error ? 'border-danger' : 'border-border', className)} {...rest} />
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function Select({ label, error, className, id, children, ...rest }: { label: string; error?: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId(); const fid = id ?? auto;
  return (
    <div className="space-y-1.5">
      <label htmlFor={fid} className="text-sm font-medium">{label}</label>
      <select id={fid} aria-invalid={!!error}
        className={cn('h-11 w-full rounded-ctl border bg-surface px-3 text-sm', error ? 'border-danger' : 'border-border', className)} {...rest}>{children}</select>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
