import { getFirebaseAuth, firebaseReady } from './firebase';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8080/api/v1';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.auth !== false && firebaseReady) {
    const u = getFirebaseAuth().currentUser;
    if (u) headers.Authorization = `Bearer ${await u.getIdToken()}`;
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: init.method ?? 'GET', headers, body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', 'Cannot reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? 'Request failed', data?.error?.details);
  return data as T;
}

/** Authenticated file download (for the CSV export). */
export async function downloadFile(path: string, filename: string) {
  const u = getFirebaseAuth().currentUser;
  if (!u) throw new ApiError(401, 'unauthorized', 'Sign in required');
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${await u.getIdToken()}` } });
  if (!res.ok) throw new ApiError(res.status, 'error', 'Export failed');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
