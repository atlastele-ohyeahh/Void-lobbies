import { Outlet } from 'react-router-dom';
import { Brand } from './Brand';

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-8"><Brand /></div>
      <div className="w-full max-w-sm"><Outlet /></div>
    </div>
  );
}
