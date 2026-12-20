import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export function PageHeader({ title, description, crumbs, actions }: {
  title: string; description?: string; crumbs?: { label: string; to?: string }[]; actions?: ReactNode;
}) {
  return (
    <header className="mb-6">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 hidden items-center gap-1 text-sm text-muted md:flex">
          {crumbs.map((c, i) => (
            <span key={c.label} className="flex items-center gap-1">
              {c.to ? <Link className="hover:text-fg" to={c.to}>{c.label}</Link> : <span>{c.label}</span>}
              {i < crumbs.length - 1 && <ChevronRight className="h-3.5 w-3.5" aria-hidden />}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          {description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}
        </div>
        {actions}
      </div>
    </header>
  );
}
