import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { CardSkeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/States';
import { ShieldAlert } from 'lucide-react';

/** UX only. The API and Firestore rules are the real enforcement. */
export function RequireAuth() {
  const ctx = useOutletContext<unknown>(); // pass the parent route's context through (event data for event tabs)
  const { user, loading, configured } = useAuth();
  const loc = useLocation();
  if (loading) return <CardSkeleton />;
  if (!configured) return <Navigate to="/login" replace />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <Outlet context={ctx} />;
}

export function RequireAdmin() {
  const { user, role, loading, configured } = useAuth();
  if (loading) return <div className="p-6"><CardSkeleton /></div>;
  if (!configured || !user) return <Navigate to="/login" replace />;
  if (role !== 'admin' && role !== 'superadmin') {
    return <div className="p-6"><EmptyState icon={ShieldAlert} title="Admins only" body="Your account does not have admin access." /></div>;
  }
  return <Outlet />;
}
