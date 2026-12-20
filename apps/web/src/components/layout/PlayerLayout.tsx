import { Link, NavLink, Outlet } from 'react-router-dom';
import { Bell, LogOut, ShieldCheck, UserCircle2 } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { Brand } from './Brand';
import { SidebarNav } from './SidebarNav';
import { PLAYER_BOTTOM_NAV, PLAYER_SIDEBAR } from '@/app/nav';
import { cn } from '@/lib/cn';

export function PlayerLayout() {
  const { user, role, signOut } = useAuth();
  const { data: notif } = useAsync(() => (user ? api<{ unread: number }>('/notifications') : Promise.resolve(null)), [user?.uid]);
  return (
    <div className="min-h-dvh md:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface md:flex">
        <div className="px-5 py-5"><Brand /></div>
        <div className="flex-1 overflow-y-auto px-3 pb-6"><SidebarNav groups={PLAYER_SIDEBAR} /></div>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-bg/90 px-4 backdrop-blur md:px-8"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="md:hidden"><Brand /></div>
        <div className="hidden md:block" />
        <div className="flex items-center gap-1">
          {user ? (
            <>
              {(role === 'admin' || role === 'superadmin') && (
                <Link to="/admin" aria-label="Admin dashboard" className="rounded-ctl p-2 text-muted hover:bg-surface-2 hover:text-fg"><ShieldCheck className="h-5 w-5" /></Link>
              )}
              <Link to="/notifications" aria-label={`Notifications${notif?.unread ? `, ${notif.unread} unread` : ''}`} className="relative rounded-ctl p-2 text-muted hover:bg-surface-2 hover:text-fg"><Bell className="h-5 w-5" />{!!notif?.unread && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-accent" />}</Link>
              <Link to="/profile" aria-label="Your profile" className="rounded-ctl p-2 text-muted hover:bg-surface-2 hover:text-fg"><UserCircle2 className="h-6 w-6" /></Link>
              <button onClick={() => void signOut()} aria-label="Sign out" className="rounded-ctl p-2 text-muted hover:bg-surface-2 hover:text-fg"><LogOut className="h-5 w-5" /></button>
            </>
          ) : (
            <Link to="/login" className="rounded-ctl bg-accent px-4 py-2 text-sm font-medium text-accent-fg">Sign in</Link>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 md:px-8 md:pb-12">
        <Outlet />
      </main>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <ul className="grid grid-cols-5">
          {PLAYER_BOTTOM_NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink to={to} end={end}
                className={({ isActive }) => cn(
                  'flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium',
                  isActive ? 'text-accent' : 'text-muted',
                )}>
                <Icon className="h-5 w-5" aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
