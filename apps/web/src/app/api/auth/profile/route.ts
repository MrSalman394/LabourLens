import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import { getBackendBaseUrl } from '@/lib/backend-url';

export async function PATCH(request: NextRequest) {
  const cookieStore = cookies();
  const token = cookieStore.get('labourlens_access_token')?.value;
  if (!token) return NextResponse.json({ message: 'Authentication required' }, { status: 401 });

  try {
    const payload = await request.json();
    const backend = await fetch(`${getBackendBaseUrl()}/auth/profile`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    const result = await backend.json().catch(() => ({ message: 'Unable to update account profile' }));
    return NextResponse.json(result, { status: backend.status, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ message: 'Account profile service is unavailable' }, { status: 503 });
  }
}

