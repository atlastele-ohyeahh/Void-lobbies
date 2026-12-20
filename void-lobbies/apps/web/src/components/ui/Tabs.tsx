import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';

/** Route-based tabs for inside a tournament or scrim. */
export function RouteTabs({ tabs }: { tabs: { to: string; label: string; end?: boolean }[] }) {
  return (
    <nav aria-label="Sections" className="-mx-4 overflow-x-auto border-b border-border px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {tabs.map((t) => (
          <li key={t.to}>
            <NavLink
              to={t.to} end={t.end}
              className={({ isActive }) => cn(
                'inline-block border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                isActive ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg',
              )}
            >{t.label}</NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
