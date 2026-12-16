import type { RoleCode } from '../types/marasim.ts';

export interface ActorSession {
  tenantId: string;
  role: RoleCode;
  actorName: string;
}

export async function apiRequest<T>(
  url: string,
  session: ActorSession,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('x-tenant-id', session.tenantId);
  headers.set('x-actor-role', session.role);
  headers.set('x-actor-name', encodeURIComponent(session.actorName));
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `خطأ في الخادم (${res.status})`);
  }
  return data as T;
}
