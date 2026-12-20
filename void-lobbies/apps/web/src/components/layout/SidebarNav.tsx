import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';
import type { NavGroup } from '@/app/nav';

export function SidebarNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="space-y-6">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-3 pb-1.5 text-xs font-medium text-muted">{g.title}</p>
          <ul className="space-y-0.5">
            {g.items.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to} end={end} onClick={onNavigate}
                  className={({ isActive }) => cn(
                    'flex items-center gap-3 rounded-ctl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
