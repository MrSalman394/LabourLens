import { NextResponse } from 'next/server';

import { getBackendBaseUrl } from '@/lib/backend-url';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.token !== 'string' || body.token.length < 20 || body.token.length > 4096) {
      return NextResponse.json({ message: 'A valid verification token is required' }, { status: 400 });
    }
    const response = await fetch(`${getBackendBaseUrl()}/auth/verify-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: body?.token }),
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({ message: 'Unable to verify email address' }));
    return NextResponse.json(data, { status: response.status, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ message: 'Email verification service is unavailable' }, { status: 503 });
  }
}
