import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

import { getBackendBaseUrl } from '@/lib/backend-url';

export async function GET() {
  const cookieStore = cookies();
  const token = cookieStore.get('labourlens_access_token')?.value;
  if (!token) return NextResponse.json({ message: 'Authentication required' }, { status: 401 });

  try {
    const response = await fetch(`${getBackendBaseUrl()}/admin/overview`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });
    const body = await response.json().catch(() => ({ message: 'Unable to load administrator overview' }));
    return NextResponse.json(body, { status: response.status, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ message: 'Administrator overview service is unavailable. Please ensure NestJS backend is running on port 4000.' }, { status: 503 });
  }
}
