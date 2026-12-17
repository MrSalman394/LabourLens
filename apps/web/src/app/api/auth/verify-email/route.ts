import { NextResponse } from 'next/server';

const API_BASE_URL = process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.token !== 'string' || body.token.length < 20 || body.token.length > 4096) {
      return NextResponse.json({ message: 'A valid verification token is required' }, { status: 400 });
    }
    const response = await fetch(`${API_BASE_URL}/auth/verify-email`, {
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
