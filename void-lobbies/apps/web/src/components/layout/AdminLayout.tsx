import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { ArrowLeft, Menu, X } from 'lucide-react';
import { Brand } from './Brand';
import { SidebarNav } from './SidebarNav';
import { Badge } from '@/components/ui/Badge';
import { ADMIN_SIDEBAR } from '@/app/nav';

export function AdminLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex items-center justify-between px-5 py-5"><Brand to="/admin" /><Badge tone="accent">Admin</Badge></div>
        <div className="flex-1 overflow-y-auto px-3 pb-6"><SidebarNav groups={ADMIN_SIDEBAR} /></div>
        <div className="border-t border-border p-3">
          <Link to="/" className="flex items-center gap-2 rounded-ctl px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg">
            <ArrowLeft className="h-4 w-4" /> Back to player app
          </Link>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-surface">
            <div className="flex items-center justify-between px-4 py-4">
              <Brand to="/admin" />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-ctl p-2 text-muted hover:bg-surface-2"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 pb-6"><SidebarNav groups={ADMIN_SIDEBAR} onNavigate={() => setOpen(false)} /></div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-bg/90 px-4 backdrop-blur lg:px-8"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-ctl p-2 text-muted hover:bg-surface-2 lg:hidden"><Menu className="h-5 w-5" /></button>
        <span className="font-display text-sm font-semibold lg:hidden">Admin</span>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 pb-12 pt-6 lg:px-8"><Outlet /></main>
    </div>
  );
}
